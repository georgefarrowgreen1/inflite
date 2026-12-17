import { localActionRequest, eventDuration, examples, suggestedApps, names as localAppNames } from "../roof/local-actions.js";
import { assistant as assistantStep, capabilityRequest, workflows } from "../roof/local-capabilities.js";
import { takeStarter, intelligenceRequest, deviceBudget, commitments, checkedHighlights, semanticOrder, rankWindows, watchLabels } from "../roof/local-intelligence.js";
/* Hive client. Server ownership is checked on every response, including every
   stream. Approved preferences and bounded checkpoints are encrypted separately. */
import { localRecovery } from "../roof/local-recovery.js";
import { createSheets } from "../../roof/sheet.js";
import { toast as showToast } from "../../roof/toast.js";
import { nativeSheets, confirmAction, promptValue } from "../roof/native.js";
import { classifyTurnIntent, requestsWeatherLocation } from "../roof/intent.js";
import { routeLocal, builtIn } from "../roof/local-router.js";
import { appNames, buildGrounding, insightPrompt, conversationRequest, conversationSource, withDialogue, directRead, resultFollowUp, localDataRequest, lookupHint, lookupBody } from "../roof/local-data.js";
import { mentionsRepository, resolveRepositoryContext } from "../roof/repository-context.js";

export function safeUrl(value) {
  try { const u = new URL(String(value)); return u.protocol === "https:" && !u.username && !u.password ? u.href : null; } catch { return null; }
}
const contextDomains = { weather: "Weather", coding: "Coding", fitness: "Fitness" };
export function conversationContextPath(item, origin) {
  if (item?.kind !== "conversation_context" || !Object.hasOwn(contextDomains, item.domain)) return null;
  const id = item.conversationId;
  if (typeof id !== "string" || !/^(?:[A-Za-z0-9_-]{1,40}|legacy-(?:[a-f0-9]{2}){1,60}-(?:research|developer|personal|fitness|tasks))$/.test(id)) return null;
  try {
    const url = new URL(item.url, origin);
    if (url.origin !== origin || url.username || url.password || url.search ||
        url.pathname !== "/hive/" || url.hash !== "#conversations=" + encodeURIComponent(id)) return null;
    return url.pathname + url.hash;
  } catch { return null; }
}
export async function* streamEvents(body, { signal, maxBytes = 8 * 1024 * 1024 } = {}) {
  if (!body?.getReader) throw Error("The response stream is unavailable.");
  const reader = body.getReader(), decoder = new TextDecoder();
  let buffer = "", event = "message", data = [], total = 0;
  function line(value) {
    if (value.endsWith("\r")) value = value.slice(0, -1);
    if (!value) { const out = data.length ? { event, data: data.join("\n") } : null; event = "message"; data = []; return out; }
    if (value.startsWith(":")) return null;
    const colon = value.indexOf(":"), key = colon < 0 ? value : value.slice(0, colon);
    let valuePart = colon < 0 ? "" : value.slice(colon + 1); if (valuePart.startsWith(" ")) valuePart = valuePart.slice(1);
    if (key === "event") event = valuePart; else if (key === "data") data.push(valuePart);
    return null;
  }
  const stop = () => reader.cancel().catch(() => {});
  signal?.addEventListener("abort", stop, { once: true });
  try {
    for (;;) {
      if (signal?.aborted) throw new DOMException("Request stopped", "AbortError");
      const { value, done } = await reader.read();
      if (signal?.aborted) throw new DOMException("Request stopped", "AbortError");
      if (value) { total += value.byteLength; if (total > maxBytes) throw Error("The response was too large."); buffer += decoder.decode(value, { stream: true }); }
      if (done) buffer += decoder.decode();
      let end;
      while ((end = buffer.indexOf("\n")) >= 0) { const result = line(buffer.slice(0, end)); buffer = buffer.slice(end + 1); if (result) yield result; }
      if (buffer.length > 1024 * 1024) throw Error("The response event was too large.");
      if (done) { if (buffer) { const result = line(buffer); if (result) yield result; } const result = line(""); if (result) yield result; break; }
    }
  } finally { signal?.removeEventListener("abort", stop); await reader.cancel().catch(() => {}); reader.releaseLock(); }
}

function node(tag, className, text) { const el = document.createElement(tag); if (className) el.className = className; if (text != null) el.textContent = String(text); return el; }
function approximateWeatherLocation(signal) {
  if (signal.aborted) return Promise.resolve(undefined);
  return new Promise(resolve => {
    let settled = false;
    function finish(location) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      resolve(location);
    }
    function cancel() { finish(); }
    const timer = setTimeout(cancel, 12000);
    signal.addEventListener("abort", cancel, { once: true });
    try {
      if (!navigator.geolocation) { cancel(); return; }
      navigator.geolocation.getCurrentPosition(({ coords: { latitude, longitude } }) => {
        if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
            !Number.isFinite(longitude) || Math.abs(longitude) > 180) { cancel(); return; }
        finish({ latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100 });
      }, cancel, { enableHighAccuracy: false, maximumAge: 0, timeout: 7000 });
    } catch { cancel(); }
  });
}
function button(text, action, className = "") { const el = node("button", className, text); el.type = "button"; el.addEventListener("click", action); return el; }
function emptyState(title, detail, action) {
  const empty = node("div", "hive-empty ifl-empty");
  empty.append(node("b", "", title));
  if (detail) empty.append(node("p", "", detail));
  if (action) empty.append(action);
  return empty;
}
function inlineMarkdown(target, text) {
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\[[^\]\n]+\]\([^\s)]+\))/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) target.append(document.createTextNode(text.slice(last, match.index)));
    const token = match[0];
    if (token.startsWith("`")) target.append(node("code", "", token.slice(1, -1)));
    else if (token.startsWith("**") || token.startsWith("__")) target.append(node("strong", "", token.slice(2, -2)));
    else { const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token), url = safeUrl(link?.[2]); if (url) { const a = node("a", "", link[1]); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; target.append(a); } else target.append(document.createTextNode(token)); }
    last = match.index + token.length;
  }
  if (last < text.length) target.append(document.createTextNode(text.slice(last)));
}
function citationLinks(target, sources, start, end) {
  const seen = new Set(); sources.forEach((source, i) => { const at = Number(source.start_index); const url = safeUrl(source.url); if (!url || !Number.isFinite(at) || at < start || at >= end || seen.has(url)) return; seen.add(url); const a = node("a", "inline-citation", String(i + 1)); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = source.title || new URL(url).hostname; a.setAttribute("aria-label", "Source " + (i + 1) + ": " + a.title); target.append(a); });
}
export function renderMarkdown(target, value, sources = [], notify = showToast) {
  target.replaceChildren(); const text = String(value || ""), lines = text.split("\n"); let i = 0, offset = 0;
  const cellText = line => line.trim().replace(/^\||\|$/g, "").split("|").map(x => x.trim());
  const appendText = (el, raw, start) => { inlineMarkdown(el, raw); citationLinks(el, sources, start, start + raw.length + 1); target.append(el); };
  while (i < lines.length) {
    const line = lines[i], start = offset;
    if (!line.trim()) { offset += line.length + 1; i++; continue; }
    if (/^\s*```/.test(line)) {
      const language = line.trim().slice(3).trim().slice(0, 40); offset += line.length + 1; i++; const code = [];
      while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i]); offset += lines[i].length + 1; i++; }
      if (i < lines.length) { offset += lines[i].length + 1; i++; }
      const box = node("div", "code-block"), head = node("div", "code-header"), pre = node("pre"), content = node("code", "", code.join("\n")); head.append(node("span", "", language || "Code"), button("Copy code", async e => { try { await navigator.clipboard.writeText(code.join("\n")); e.currentTarget.textContent = "Copied"; } catch { notify("Select and copy the code manually."); } })); pre.append(content); box.append(head, pre); target.append(box); continue;
    }
    if (i + 1 < lines.length && line.includes("|") && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
      const wrapper = node("div", "table-scroll"), table = node("table"), head = node("thead"), row = node("tr"); for (const cell of cellText(line)) { const th = node("th"); inlineMarkdown(th, cell); row.append(th); } head.append(row); table.append(head); offset += line.length + lines[i + 1].length + 2; i += 2; const tbody = node("tbody");
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) { const tr = node("tr"); for (const cell of cellText(lines[i])) { const td = node("td"); inlineMarkdown(td, cell); tr.append(td); } tbody.append(tr); offset += lines[i].length + 1; i++; } table.append(tbody); wrapper.append(table); target.append(wrapper); continue;
    }
    const heading = /^(#{1,4})\s+(.+)$/.exec(line); if (heading) { appendText(node("h" + Math.min(heading[1].length + 1, 4)), heading[2], start); offset += line.length + 1; i++; continue; }
    if (/^\s*>/.test(line)) { const quote = node("blockquote"); inlineMarkdown(quote, line.replace(/^\s*>\s?/, "")); citationLinks(quote, sources, start, start + line.length + 1); target.append(quote); offset += line.length + 1; i++; continue; }
    const listMatch = /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.exec(line);
    if (listMatch) { const list = node(/^\s*\d/.test(line) ? "ol" : "ul"); while (i < lines.length && /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(lines[i])) { const li = node("li"); inlineMarkdown(li, lines[i].replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)/, "")); citationLinks(li, sources, offset, offset + lines[i].length + 1); list.append(li); offset += lines[i].length + 1; i++; } target.append(list); continue; }
    const paragraph = [line]; offset += line.length + 1; i++; while (i < lines.length && lines[i].trim() && !/^(?:#{1,4}\s|\s*```|\s*>|\s*[-*+]\s|\s*\d+[.)]\s)/.test(lines[i]) && !(i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1]))) { paragraph.push(lines[i]); offset += lines[i].length + 1; i++; }
    const p = node("p"); inlineMarkdown(p, paragraph.join("\n")); citationLinks(p, sources, start, offset); target.append(p);
  }
}

export function createHiveClient(root, { fw = null } = {}) {
  if (!root) throw new TypeError("Hive needs a mount root");
  const lifetime = new AbortController();
  const ids = new Map([...root.querySelectorAll("[id]")].map(el => [el.id, el]));
  let disposed = false, shown = true, route = null, routeEpoch = 0, routing = false;
  const $ = id => ids.get(id) || root.querySelector(`[id="${id}"]`) || sheets?.elements?.().map(el => el.querySelector(`[id="${id}"]`)).find(Boolean);
  const all = selector => [...new Set([root, ...(sheets?.elements?.() || [])].flatMap(el => [...el.querySelectorAll(selector)]))];
  const listen = (target, event, handler, options = {}) => target?.addEventListener(event, handler, { ...options, signal: lifetime.signal });
  const visible = () => !disposed && shown && document.visibilityState === "visible" && (!fw || fw.visible());
const modeNames = { research: "Research", developer: "Developer", personal: "Personal", fitness: "Cycling & fitness", tasks: "Task planning" };
const state = { owner: null, epoch: 0, controllers: new Set(), health: null, settings: null, conversations: [], conversation: null, messages: [], messagePage: {}, activeId: null, context: [], repositories: [], models: [], stream: null, dispatching: false, navigation: 0, contextLoad: 0, contexts: [], tasks: [], scheduleContext: [], patches: [], selectedPatch: null, codingRuns: [], codingObserver: null, codingLoading: false, codingLoadError: "", codingContinuation: null, codingRestart: null, codingReview: null, codingDispatching: false, environments: [], environmentsReady: null, environmentsLoading: false, environmentId: "", environmentEditingRevision: null, environmentEditorSession: 0, environmentEditorVersion: 0, environmentsRequest: 0, taskTabs: new Map(), taskExpanded: new Map(), taskChanges: new Map(), drafts: new Map(), privateReady: false, checking: null, workspaceContext: [], contextPending: false, briefs: [] };
let sheets, navigationSheet, activeToast;
let keyboardHost;
let restingWidth = document.documentElement.clientWidth;
let restingHeight = document.documentElement.clientHeight;
let codingInbox;
let briefRequest = null, briefListRequest = null;
let runsRequest = null;
let runTimeline = null, answerSubmission = null;
let weatherLocationRequest = null;
let localWriter = null, catalogRevision = 0;
let repositoryReview = null;
let runDraft = null;
let threadsRequest = null, threadsArchived = null, threadsError = "", threadSelection = null;
let threadListLimit = 50, threadFilter = "", threadCursor = null, threadSearch = null, threadSearchTimer = 0;
let loadingBaseHistory = false, composingHistory = false;
let threadView = null;
const mobileQuery = "(max-width: 720px)";
const dirtyForms = new Set();
const preferenceFields={"memory-enabled":"memoryEnabled","memory-text":"memory","daily-request-limit":"dailyRequestLimit","daily-budget":"dailyBudgetUsd","default-timezone":"timezone"};
const changedPreferences=new Set();
let preferencesVersion=0;
const codingSnapshots = new WeakMap();
let providerOff = null, routeSyncSuppressed = 0, nativeSettings = null, paintFrame = 0, queuedMessage = null;
const identityHost = () => nativeSettings?.current() ? nativeSettings.fw : fw;
function isRideRequest() {
  if (state.conversation?.archived) return false;
  const prompt = $("prompt").value.trim();
  return /^(?:(?:please|can you|could you)\s+)*(?:plan(?:\s+and\s+watch)?|watch|schedule|reschedule|move|fit)\s+(?:(?:me|in|a|an|my|this|the|next|solo|long|weekend|training|bike|bicycle|cycling|endurance|one|two|three|four|hours?|hrs?|minutes?|mins?|\d+(?:\.\d+)?)[\s-]+){0,9}(?:ride|cycle)\b/i.test(prompt) ||
    /^(?:(?:please|can you|could you)\s+)*find\s+(?:a|the)\s+(?:dry|drier|safer|better|best)\s+(?:window|time|departure)\s+for\s+(?:my|this|the)\s+(?:(?:long|next|weekend|planned|endurance|training)\s+){0,4}ride\b/i.test(prompt);
}
async function openRideWatch(trigger, prompt = "", localPlan = false) {
  if (!state.privateReady || !state.owner || disposed || sheets.top()?.el.id === "ride-watch-dialog") return;
  const ctrl = new AbortController(), body = $("ride-watch-body");
  let cleanup, createdId;
  const generation = state.navigation, originId = state.activeId;
  const handle = openDialog("ride-watch", trigger, { onClose: () => {
    ctrl.abort(); cleanup?.(); body.replaceChildren();
    if (createdId && generation === state.navigation && state.activeId === createdId) replaceConversationUrl(createdId);
  } });
  if (handle?.closed) return;
  body.replaceChildren(node("p", "muted", "Loading ride planner…"));
  try {
    const { mountRideWatch } = await import("../roof/ride-watch.js");
    if (ctrl.signal.aborted || disposed || handle.closed) return;
    const attachToConversation = !localPlan && !!prompt.trim() && state.health?.thread?.receiptsReady === true;
    cleanup = mountRideWatch({ body, api, signal:ctrl.signal, prompt, go(path) {
      handle.now(); if (fw) fw.nav.go(path); else window.location.assign(path);
    }, ...(attachToConversation ? {
      async conversationForReceipt() {
        const current = () => generation === state.navigation && !disposed && !handle.closed;
        const previousId = state.activeId;
        routeSyncSuppressed++;
        try {
          const conversation = await ensureConversation({ prompt, mode: "fitness", repository: "" }, { signal: ctrl.signal, current });
          if (!previousId) createdId = conversation.id;
          return conversation.id;
        } finally { routeSyncSuppressed--; }
      },
      onReceipt(entry, conversationId) {
        if (disposed || generation !== state.navigation || conversationId !== state.activeId) return;
        threadView ||= createThreadView(conversationId);
        applyThreadChanges(threadView, [{ kind: entry.kind, id: entry.id, operation: "upsert", entry }]);
        if ($("prompt").value === prompt) {
          state.drafts.delete(originId || "new");
          $("prompt").value = "";
          $("fitness-consent").checked = false;
          $("conversation-context-consent").checked = true;
          saveDraft(); resizePrompt(); updateComposer();
        }
        void refreshThreadView();
      },
    } : {})
    });
  } catch (err) {
    if (!ctrl.signal.aborted && !disposed) body.replaceChildren(node("p","error",errorText(err)));
  }
}
async function openFollowThrough(trigger) {
  if (!state.privateReady || !state.owner || disposed || sheets.top()?.el.id === "follow-through-dialog") return;
  const ctrl = new AbortController(), body = $("follow-through-body");
  const handle = openDialog("follow-through", trigger, { onClose: () => { ctrl.abort(); body.replaceChildren(); } });
  if (!handle || handle.closed) return;
  body.replaceChildren(node("p", "field-help", "Opening follow-through…"));
  try {
    const { mountFollowThrough } = await import("../roof/follow-through.js");
    if (!ctrl.signal.aborted && !disposed) mountFollowThrough({ body, api, signal:ctrl.signal });
  } catch (error) {
    if (!ctrl.signal.aborted && !disposed) body.replaceChildren(node("p", "error", errorText(error)));
  }
}
function renderAnswer(target, value, sources) { return renderMarkdown(target, value, sources, toast); }
function timestamp(value) { if (!value) return ""; const d = new Date(typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); }
function shortDate(value) { if (!value) return ""; return new Date(Number(value) || value).toLocaleDateString([], { month: "short", day: "numeric" }); }
function recordTime(value) {
  const time = node("time", "record-time"), date = new Date(Number(value) || value);
  if (!value || Number.isNaN(date.getTime())) { time.hidden = true; return time; }
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  time.textContent = date.toLocaleDateString([], { month: "short", day: "numeric", year }) + " · " + date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  time.dateTime = date.toISOString();
  return time;
}
function money(value) { return typeof value === "number" && Number.isFinite(value) ? "$" + value.toFixed(value < 0.01 && value > 0 ? 4 : 2) : "Unavailable"; }
function uuid() { return crypto.randomUUID(); }
function toast(message) {
  if (disposed) return;
  activeToast = fw?.toast ? fw.toast(message) : showToast(message);
}
function feedback(id, message, error = false) { const el = $(id); el.textContent = message || ""; el.classList.toggle("error", error); }
function errorText(error) { return (error?.message || "Something went wrong. Try again.") + (error?.requestId ? " Reference: " + error.requestId : ""); }
function actionableError(error, id) {
  if (disposed) return;
  if (id) feedback(id, errorText(error), true); else toast(errorText(error));
  if (error?.code !== "identity_confirmation_required") return;
  const target = $(id || "setup-message");
  if (!id) { target.replaceChildren(node("span", "", "Confirm your identity to finish this setup, then retry here.")); $("setup-banner").hidden = false; }
  const recover = identityHost()?.confirmIdentity ? button("Confirm identity", async () => {
    if (await identityHost().confirmIdentity({ reason: "Confirm your InFlite account to update Hive connections.", expectedOwner: state.owner, signal: lifetime.signal })) {
      feedback(id || "setup-message", "Identity confirmed. Retry your change.");
    }
  }, "identity-recovery") : node("a", "identity-recovery", "Confirm identity in InFlite");
  if (!identityHost()?.confirmIdentity) recover.href = "/#settings=account-confirm";
  target.append(document.createTextNode(" "), recover);
}
async function busy(control, action, feedbackId) {
  if (disposed || control.disabled || control.classList.contains("busy-label")) return;
  control.disabled = true; control.classList.add("busy-label");
  try { return await action(); }
  catch (error) {
    if (error.accountChanged) return;
    // This explicit server rejection happens before the write. Never retry an
    // ambiguous network failure, which could repeat a successful operation.
    if (error.code === "identity_confirmation_required" && identityHost()?.confirmIdentity) {
      try {
        const owner = state.owner, epoch = state.epoch;
        const confirmed = await identityHost().confirmIdentity({ reason: "Confirm your InFlite account to save this Hive change.", expectedOwner: owner, signal: lifetime.signal });
        checkEpoch(epoch);
        if (confirmed && state.owner === owner) return await action();
      } catch (retryError) { if (!retryError.accountChanged) actionableError(retryError, feedbackId); return; }
    }
    actionableError(error, feedbackId);
  } finally { control.disabled = false; control.classList.remove("busy-label"); if (!disposed) updateComposer(); }
}
function clearPrivateState(message = "Your session changed. Checking access…") {
  clearLocalTurns();
  localWriter = null;
  ++catalogRevision;
  window.dispatchEvent(new Event("hive-local-revoked"));
  weatherLocationRequest?.controller.abort();
  briefListRequest?.abort(); briefListRequest = null; showBriefList();
  threadsRequest?.abort(); threadsRequest = null; threadsArchived = null; threadsError = ""; threadListLimit = 50; threadFilter = ""; threadCursor = null; threadSearch = null; clearTimeout(threadSearchTimer);
  loadingBaseHistory=false; composingHistory=false;
  changedPreferences.clear(); preferencesVersion++;
  cancelThreadSelection();
  clearThreadView();
  answerSubmission = null;
  clearTimeout(state.codingReview?.publishTimer);
  detachCodingObserver(); state.codingRuns = []; state.codingContinuation = null; state.codingRestart = null; state.codingReview = null; state.codingLoading = false; state.codingLoadError = ""; state.codingDispatching = false;
  state.environments = []; state.environmentsReady = null; state.environmentsLoading = false; state.environmentId = ""; state.environmentEditingRevision = null; state.environmentEditorSession++; state.environmentEditorVersion++; state.environmentsRequest++; state.taskTabs.clear(); state.taskExpanded.clear(); state.taskChanges.clear();
  state.epoch++; state.stream?.controller.abort(); state.stream = null; state.dispatching = false; state.owner = null; state.health = null; state.conversation = null; state.conversations = []; state.messages = []; state.activeId = null; state.context = []; state.contexts = []; state.repositories = []; state.models = []; state.tasks = []; state.scheduleContext = []; state.patches = []; state.selectedPatch = null; state.settings = null; state.privateReady = false; state.drafts.clear(); state.workspaceContext = []; state.contextPending = false; state.briefs = []; dirtyForms.clear(); state.navigation++; state.contextLoad++;
  for (const controller of state.controllers) controller.abort(); state.controllers.clear(); state.messagePage = {};
  for (const id of ["messages", "conversation-list", "attached-context", "provider-health", "usage-totals", "usage-requests", "briefs-list", "brief-detail", "context-list", "patches-list", "patch-detail", "inbox-list", "schedules-list", "schedule-runs-list", "schedule-context", "thread-summary-text", "environments-list"]) $(id)?.replaceChildren();
  for (const id of ["prompt", "provider-key", "github-token", "memory-text", "daily-request-limit", "daily-budget", "default-timezone", "schedule-timezone", "schedule-prompt", "schedule-title", "conversation-search", "environment-id", "environment-name", "environment-branch", "environment-setup", "environment-test"]) if ($(id)) $(id).value = "";
  sheets.closeAll();
  activeToast?.close();
  for (const id of ["provider-feedback", "github-feedback", "preferences-feedback", "patch-feedback", "inbox-feedback", "context-feedback", "schedule-feedback", "context-repository", "github-health", "conversation-status", "coding-feedback", "environment-feedback", "environments-feedback", "start-coding-feedback", "toast"]) if ($(id)) $(id).textContent = "";
  $("inbox-filter").value = "all";
  for (const id of ["repository", "schedule-repository", "provider-model", "environment-repository", "coding-environment"]) if ($(id)) $(id).replaceChildren();
  $("environment-form").hidden = true; syncEnvironmentLayout();
  $("schedule-id").value = ""; $("fitness-consent").checked = false; $("conversation-context-consent").checked = true; $("schedule-fitness-consent").checked = false; $("memory-enabled").checked = false; $("conversation-menu").hidden = true; $("thread-summary").hidden = true; $("older-history").hidden = true; $("schedule-form").hidden = true; $("schedule-runs").hidden = true;
  replaceConversationUrl(null); navigation(false);
  setConversationTitle("New conversation"); $("connection-label").textContent = "Sign in required"; $("session-notice").textContent = message; root.classList.add("session-check"); updateComposer();
}
function checkEpoch(epoch) { if (disposed || epoch !== state.epoch) { const error = Error("This response belongs to a previous session."); error.accountChanged = true; throw error; } }
function inspectOwner(response, data, { health = false } = {}) {
  const next = response.headers.get("X-Hive-Owner") || (health && typeof data?.owner === "string" ? data.owner : null);
  if ((state.owner && next && state.owner !== next) || data?.code === "session_changed") { clearPrivateState(); const e = Error("Your account changed. Reloading Hive…"); e.accountChanged = true; queueMicrotask(() => { if (!disposed) bootstrap(); }); throw e; }
  if ((response.status === 401 || response.status === 403) && (["sign_in_required", "access_denied"].includes(data?.code) || /^(Sign in required|Access denied)$/.test(data?.error || ""))) {
    clearPrivateState("Sign in to InFlite to continue. Your private workspace has been cleared.");
    const link = node("a", "", "Open InFlite sign-in"); link.href = "/account"; $("session-notice").append(node("br"), link);
    const error = Error(data.error || "Sign in to continue."); error.accountChanged = true; throw error;
  }
  if (response.ok && !next) throw Error("Hive could not verify this response's account. Refresh the page.");
  if (next && !state.owner) state.owner = next;
  return next;
}
function privateRequest({signal,timeout=120000}={}) {
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeout);
  state.controllers.add(controller);
  const stop = () => controller.abort(); signal?.addEventListener("abort", stop, { once: true });
  if (signal?.aborted) controller.abort();
  return {signal:controller.signal, close() {
    clearTimeout(timer); signal?.removeEventListener("abort", stop); state.controllers.delete(controller);
  }};
}
async function api(path, method = "GET", body, options = {}) {
  const epoch=state.epoch, request=privateRequest(options);
  try {
    const headers = { "Content-Type":"application/json", "X-Inflite":"1" };
    if (state.owner) headers["X-Hive-Owner"] = state.owner;
    if (path === "session" && options.shellOwner) headers["X-Inflite-Owner"] = String(options.shellOwner);
    const response = await fetch("/hive/api/" + path, { method, credentials:"same-origin", cache:"no-store", headers,
      ...(body === undefined ? {} : { body:JSON.stringify(body) }), signal:request.signal });
    let data;
    try { data = await response.json(); }
    catch {
      request.signal.throwIfAborted();
      const error = Error("Hive returned an unreadable response. Try again.");
      if (path === "local/data") error.status = response.status;
      throw error;
    }
    checkEpoch(epoch); inspectOwner(response, data, { health: path === "health" || path === "session" });
    if (!response.ok) { const e = Error(data.error || "Request failed."); e.code = data.code; e.requestId = data.requestId; e.status = response.status; throw e; }
    return data;
  } catch (error) { checkEpoch(epoch); throw error; }
  finally { request.close(); }
}
async function download(path, name, {signal}={}) {
  const epoch = state.epoch, request = privateRequest({signal});
  try {
    const response = await fetch("/hive/api/" + path, { credentials: "same-origin", cache: "no-store", signal: request.signal, headers: { "X-Inflite": "1", ...(state.owner ? { "X-Hive-Owner": state.owner } : {}) } });
    if (!response.ok) { let data = {}; try { data = await response.json(); } catch {} checkEpoch(epoch); inspectOwner(response, data); throw Error(data.error || "The export could not be downloaded."); }
    checkEpoch(epoch); inspectOwner(response, null);
    const blob = await response.blob(); checkEpoch(epoch);
    const url = URL.createObjectURL(blob), a = node("a");
    try { a.href = url; a.download = name; root.append(a); a.click(); }
    finally { a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  } catch (error) { checkEpoch(epoch); throw error; }
  finally { request.close(); }
}
function titleFilename(value) { return (String(value || "hive").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "hive") + ".md"; }
function setConversationTitle(title, { localOnly = false } = {}) {
  const heading = $("conversation-title");
  heading.textContent = title;
  heading.title = title;
  heading.classList.toggle("sr-only", localOnly);
}
let historyCollapsed = false;
function syncHistory() {
  root.classList.toggle("history-hidden", historyCollapsed);
  for (const button of root.querySelectorAll(".history-toggle")) {
    button.setAttribute("aria-expanded", String(!historyCollapsed));
    button.title = historyCollapsed ? "Show history" : "Hide history";
    button.setAttribute("aria-label", button.title);
  }
}
function drawerLayout(narrow = matchMedia(mobileQuery).matches) {
  return narrow || root.classList.contains("ifl-in-pane");
}
function placeSidebar(narrow) {
  const drawer = drawerLayout(narrow);
  if (!drawer) navigation(false);
  const slot = $(drawer ? "navigation-slot" : "sidebar-slot"), sidebar = $("hive-sidebar");
  if (sidebar.parentNode !== slot) slot.append(sidebar);
}
function navigation(open, { search = !!fw } = {}) {
  if (!open) return navigationSheet?.now();
  if (navigationSheet) return;
  if (!drawerLayout()) {
    historyCollapsed = false;
    syncHistory();
    $("conversation-search").focus();
    return;
  }
  const toggle = $("navigation-toggle");
  toggle.setAttribute("aria-expanded", "true");
  toggle.focus({ preventScroll: true });
  $("navigation-slot").append($("hive-sidebar"));
  navigationSheet = sheets.openEl($("navigation-dialog"), { focus: search ? $("conversation-search") : undefined, onClose: () => {
    navigationSheet = null;
    toggle.setAttribute("aria-expanded", "false");
    if (!drawerLayout()) $("sidebar-slot").append($("hive-sidebar"));
  } });
}
function openDialog(name, trigger, options) {
  if (trigger && navigationSheet?.el.contains(trigger)) trigger = $("navigation-toggle");
  navigation(false);
  const top = sheets.top();
  if (top?.el.id === "workspace-dialog" && name !== "workspace") {
    top.now();
    trigger = $("open-workspace");
  }
  trigger?.focus({ preventScroll: true });
  return sheets.openEl($(name + "-dialog"), options);
}
function clearNativeKeyboard() {
  if (!keyboardHost) return;
  document.documentElement.style.removeProperty("--hive-wallpaper-height");
  keyboardHost.style.removeProperty("--hive-visible-height");
  keyboardHost.style.removeProperty("--hive-visible-top");
  keyboardHost.removeAttribute("data-hive-keyboard");
  keyboardHost.classList.remove("hive-keyboard");
  keyboardHost = null;
  fw?.tabs?.away(false);
}
function fitComposerViewport() {
  const viewport = window.visualViewport;
  const layout = document.documentElement;
  const typing = matchMedia("(any-pointer: coarse)").matches && document.activeElement === $("prompt");
  // Some installed browsers shrink both viewports. Keep the pre-keyboard
  // height for this orientation until the keyboard is dismissed.
  if (layout.clientWidth !== restingWidth || (!typing && !keyboardHost)) {
    restingWidth = layout.clientWidth;
    restingHeight = layout.clientHeight;
  }
  const covered = viewport && Math.max(restingHeight, layout.clientHeight) - viewport.height;
  const host = fw ? fw.screenEl?.closest("#in") : root;
  if (!host || !visible() || (!typing && !keyboardHost) || !viewport || Math.abs(viewport.scale - 1) >= .01 ||
      covered <= 80 || root.classList.contains("ifl-in-pane")) return clearNativeKeyboard();
  if (host !== keyboardHost) {
    clearNativeKeyboard();
    keyboardHost = host;
    if (fw) {
      host.setAttribute("data-hive-keyboard", "");
      fw.tabs?.away(true);
    } else host.classList.add("hive-keyboard");
  }
  host.style.setProperty("--hive-visible-top", Math.max(0, Math.round(viewport.offsetTop)) + "px");
  host.style.setProperty("--hive-visible-height", Math.round(viewport.height) + "px");
  layout.style.setProperty("--hive-wallpaper-height", Math.max(restingHeight, layout.clientHeight) + "px");
}
function currentModel() { return $("provider-model").value === "custom" ? $("provider-custom-model").value.trim() : $("provider-model").value; }
function updateModelHelp() { const model = state.models.find(item => item.id === currentModel()); $("model-help").textContent = model?.note || (model?.available === false ? "This saved model is unavailable to the current project. Choose an available model or reconnect another project." : model?.capabilitiesVerified === false ? "Saved custom model. Its workspace capabilities are unverified; test a short response before using it." : model ? "This model is available to your project. A short test checks the selected workflow." : $("provider-model").value === "custom" ? "Enter a Responses-compatible model ID. Its availability is checked when you save; workspace capabilities may remain unverified." : "Save a connection to check models available to your OpenAI project."); }
function fillModels(models = [], selected) {
  const select = $("provider-model"), previous = selected || currentModel() || "gpt-6.2-sol";
  state.models = models; select.replaceChildren(); const seen = new Set();
  for (const model of models) { if (!model?.id || seen.has(model.id)) continue; seen.add(model.id); const option = node("option", "", (model.label || model.id) + (model.available === false ? " (unavailable)" : model.capabilitiesVerified === false ? " (capabilities unverified)" : "")); option.value = model.id; option.disabled = model.available === false; select.append(option); }
  if (!models.length) { const option = node("option", "", "GPT-6.2 Sol"); option.value = "gpt-6.2-sol"; select.append(option); seen.add(option.value); }
  const custom = node("option", "", "Enter a model ID…"); custom.value = "custom"; select.append(custom);
  select.value = seen.has(previous) ? previous : "custom"; $("provider-custom-model").value = previous; $("custom-model-label").hidden = select.value !== "custom";
  updateModelHelp();
}
function renderHealth() {
  const health = state.health, provider = health?.provider || {}, ready = health?.storage?.ready === true;
  const codingUpgrade = ready && health?.coding?.storageReady === false;
  const environmentsUpgrade = ready && health?.environments?.ready === false;
  const workspaceContextUpgrade = ready && health?.workspaceContext?.ready === false;
  const runsUpgrade = ready && health?.runs?.ready === false;
  $("setup-banner").hidden = ready && !codingUpgrade && !environmentsUpgrade && !workspaceContextUpgrade && !runsUpgrade; $("upgrade-storage").disabled = !health; $("upgrade-storage").hidden = health?.storage?.code === "storage_missing";
  $("setup-message").textContent = health?.storage?.code === "storage_missing" ? "Connect Hive storage in the deployment settings, then reload this page." : codingUpgrade ? "Upgrade storage to save coding tasks and reconnect to their progress. Your conversations are ready to use." : environmentsUpgrade ? "Save reusable cloud environments with repository setup and focused checks." : workspaceContextUpgrade ? "Enable selected Mail context and connected app drafts in your InFlite workspace. Existing conversations remain available." : runsUpgrade ? "Enable saved timelines and checkpoints for Hive runs." : "Prepare storage for conversations, sources and saved work.";
  $("upgrade-storage").textContent = codingUpgrade ? "Enable coding tasks" : environmentsUpgrade ? "Enable cloud environments" : workspaceContextUpgrade ? "Enable connected context" : runsUpgrade ? "Enable run timelines" : "Prepare workspace";
  const status = $("connection-status");
  let label = "Connect OpenAI", kind = "attention";
  if (!ready) label = "Finish setup";
  else if (provider.keySaved && provider.decryptable === false) { label = "Connection needs attention"; kind = "error"; }
  else if (provider.error || provider.lastErrorCode) { label = "Connection needs attention"; kind = "error"; }
  else if (provider.keySaved && provider.lastSuccessAt) { label = "Ready · " + (provider.model || "OpenAI"); kind = "ready"; }
  else if (provider.keySaved) label = "Key saved · Test connection";
  $("connection-label").textContent = label; status.dataset.state = kind;
  const summary = $("provider-health"); summary.replaceChildren();
  const pill = (text, ok) => summary.append(node("span", "health-pill " + (ok ? "ok" : ""), text));
  pill(ready ? "Storage ready" : "Storage setup needed", ready);
  pill(provider.keySaved ? "Key saved" : "No key saved", provider.keySaved);
  if (provider.keySaved) pill(provider.decryptable ? "Saved key readable" : "Saved key unavailable", provider.decryptable);
  if (provider.lastSuccessAt) summary.append(node("span", "health-pill", "Last successful response: " + timestamp(provider.lastSuccessAt)));
  if (typeof provider.error === "string" && provider.error) summary.append(node("p", "field-feedback error", provider.error));
  else if (provider.lastErrorCode) summary.append(node("span", "health-pill error", "Last check: " + provider.lastErrorCode.replaceAll("_", " ")));
  $("test-provider").disabled = !ready || !provider.keySaved || provider.decryptable === false;
  $("load-models").disabled = !provider.keySaved; $("remove-provider").disabled = !provider.keySaved;
  if (provider.model && !$("provider-form").contains(document.activeElement)) fillModels(state.models, provider.model);
  $("github-health").textContent = health?.github?.connected ? "Connected" + (health.github.login ? " as " + health.github.login : "") : "Public repositories are available without a saved GitHub token.";
  const scheduling = health?.scheduling;
  $("scheduling-status").textContent = scheduling?.available ? "Tasks are saved paused. Enabling a task allows recurring API usage." : scheduling?.reason || "Tasks can be drafted. Recurring execution needs deployment configuration.";
  updateComposer();
}
function turnIntent(prompt = $("prompt").value) {
  const previous = state.messages.at(-1);
  const recentCoding = state.codingRuns.some(run => run.createdAt > (previous?.created_at || 0));
  const previousMode = recentCoding ? "developer" : previous?.mode || state.conversation?.mode;
  const intent = classifyTurnIntent(prompt, { previousMode });
  if (intent.mode === "personal" && !intent.actionRequested && mentionsRepository(prompt, state.repositories))
    return classifyTurnIntent(prompt + " in the repository", { previousMode });
  return intent;
}
function turnOptions(intent) {
  const mode = intent.mode;
  const repository = mode === "developer" ? $("repository").value : "";
  return {
    mode,
    ...(repository ? { repository } : {}),
    includeFitness: mode === "fitness" && $("fitness-consent").checked,
    context: repository ? state.context.filter(item => item.repository === repository).map(contextDescriptor) : [],
    webSearch: intent.needsResearch === true
  };
}
function wantsWeatherLocation(prompt = $("prompt").value) {
  return requestsWeatherLocation(prompt, state.messages.slice(-3).map(message => message.prompt));
}
async function locateForWeather(current) {
  const controller = new AbortController();
  const status = $("conversation-status"), message = "Requesting your approximate location…";
  const request = { controller, current };
  weatherLocationRequest = request;
  status.textContent = message;
  updateComposer();
  try {
    const location = await approximateWeatherLocation(controller.signal);
    return controller.signal.aborted ? null : location;
  } finally {
    if (weatherLocationRequest === request) {
      weatherLocationRequest = null;
      if (status.textContent === message) status.textContent = "";
      if (!disposed) updateComposer();
    }
  }
}
function codeRequested(intent = turnIntent()) {
  return intent.explicitCodeWork || !!state.codingContinuation || !!state.codingRestart;
}
function reviewRepository() {
  if (!repositoryReview?.prompt || repositoryReview.generation !== state.navigation ||
      repositoryReview.prompt !== $("prompt").value.trim()) return null;
  return repositoryReview.resolution?.status === "found" ? repositoryReview.resolution.repository : "";
}
function currentRepository() {
  return reviewRepository() ?? $("repository").value;
}
function renderRepositoryDiscovery(review) {
  const group = $("repository-discovery"), status = $("repository-discovery-status"), choices = $("repository-candidates");
  group.hidden = !review?.prompt;
  choices.replaceChildren();
  if (!review?.prompt) { status.textContent = ""; return; }
  if (!review.resolution) {
    status.textContent = review.error || "Finding the repository…";
    if (review.error) choices.append(button("Try again", () => resolveReviewRepository(review), "quiet-button"));
    return;
  }
  const { status: outcome, repository, candidates = [], requested = [], evidence } = review.resolution;
  if (evidence === "binding-conflict") {
    status.textContent = "This conversation is linked to " + state.conversation?.repository +
      ". Edit your request or open a new conversation to use a different repository.";
    return;
  }
  if (outcome === "ambiguous" && requested.length > 1) {
    status.textContent = "This request names more than one repository. Name one repository for this task.";
    return;
  }
  status.textContent = outcome === "found" ? "Found repository " + repository
    : outcome === "ambiguous" ? "Which repository?"
    : outcome === "missing" ? "Hive couldn’t verify the repository in this request."
    : "Name a repository in your message or choose one below.";
  for (const candidate of outcome === "ambiguous" ? candidates : []) {
    choices.append(button(candidate, () => {
      setRepository(candidate);
      $("repository").dispatchEvent(new Event("change"));
    }, "quiet-button"));
  }
}
async function resolveReviewRepository(review) {
  review.controller?.abort();
  review.prompt = $("prompt").value.trim();
  review.resolution = null;
  review.error = "";
  const intent = turnIntent(review.prompt);
  if (intent.mode !== "developer" && !codeRequested(intent)) {
    review.prompt = "";
    renderRepositoryDiscovery(review);
    updateComposer();
    return;
  }
  const recovery = state.codingRuns.find(run => run.id === (state.codingContinuation || state.codingRestart?.id));
  if (recovery) {
    review.resolution = { status: "found", repository: recovery.repository, candidates: [] };
    renderRepositoryDiscovery(review);
    updateComposer();
    return;
  }
  const controller = new AbortController();
  review.controller = controller;
  const current = () => repositoryReview === review && review.controller === controller &&
    !controller.signal.aborted && review.generation === state.navigation &&
    review.prompt === $("prompt").value.trim();
  const repository = $("repository").value, mode = "developer";
  renderRepositoryDiscovery(review);
  updateComposer();
  try {
    const result = await api("context/resolve", "POST", {
      prompt: review.prompt, mode, ...(state.activeId ? { conversationId: state.activeId } : {}),
      ...(repository ? { repository } : {}),
    }, { signal: controller.signal, timeout: 15000 });
    if (current()) review.resolution = result.resolution;
  } catch (error) {
    if (current() && !error.accountChanged) review.error = errorText(error);
  } finally {
    if (current()) { renderRepositoryDiscovery(review); fillEnvironmentChoices(); updateComposer(); }
  }
}
// Keep device-only turns outside state.messages. Server updates, exports,
// conversation history and the next web request only see saved web messages.
const routingPreferences = import("../roof/local-storage.js").catch(() => null);
let chatMode = "auto", automaticWriting = false, modeChosen = false;
let localRun = null, chatEngine = null, activeLookup = null;
let localEnabled = false, lookupEnabled = false;
const localTurns = [];
const localResume = localRecovery();
let restored, localDraft = "", recentRequest, editorDraft, recoveryHint = "";
function checkpoint() {
  if (!localEnabled || !state.privateReady || disposed) return;
  return localResume.save(state.owner, localDraft || recentRequest || editorDraft ? {
    thread:state.activeId, draft:localDraft, recent:recentRequest, editor:editorDraft,
  } : null);
}
function checkpointDraft() {
  if (!localEnabled || !state.privateReady) return;
  const value = $("prompt").value;
  const draft = value && (chatMode === "local" || localRequest() !== null) ? value : "";
  if (draft === localDraft) return;
  restored = null;
  recoveryHint = "";
  localDraft = draft;
  void checkpoint();
}
function forgetCheckpoint() {
  localDraft = "";
  recoveryHint = "";
  restored = recentRequest = editorDraft = null;
  localResume.clear();
}
function recoverLocal() {
  if (!restored || restored.thread !== state.activeId) return;
  const {draft, recent, editor} = restored;
  restored = null;
  if (!localEnabled || localRun || localTurns.length || $("prompt").value) return;
  editorDraft = editor;
  localDraft = draft;
  if (recent && !recent.answer && !draft) {
    localDraft = recent.prompt;
    recoveryHint = recent.status === "completed" || recent.status === "partial"
      ? "Question restored. Earlier context wasn’t saved."
      : "Request restored. Send again to retry locally.";
  } else if (recent) {
    recentRequest = recent;
    localTurns.push({ ...recent, fromComposer:true, canRestoreAnswer:!!recent.answer, id:uuid(), afterId:state.messages.at(-1)?.id, input:{},
      status:recent.answer ? recent.status : "interrupted",
      error:recent.answer ? "" : "Request restored. Review before retrying." });
    if (!state.activeId) setConversationTitle("Local chat", { localOnly: true });
  }
  if (localDraft) {
    // A recovered request must never fall through to Web, even if the
    // device has since evicted the model or the default mode changed.
    chatMode = "local";
    $("prompt").value = localDraft;
    saveDraft(); resizePrompt();
  }
}
function reopenEditor() {
  if (editorDraft && !sheets.top() && !disposed && visible()) void showPanel("local");
}
function expandSuggestions(expand) {
  const toggle = root.querySelector(".suggestions-toggle");
  if (!toggle) return;
  toggle.setAttribute("aria-expanded", String(expand));
  $("hive-more").hidden = !expand;
}
function showChatMode() {
  const welcome = root.querySelector(".welcome");
  if (welcome && welcome.dataset.mode !== chatMode) {
    welcome.dataset.mode = chatMode;
    expandSuggestions(false);
  }
  for (const starter of root.querySelectorAll(".welcome [data-starter], .welcome [data-prompt]")) {
    starter.hidden = Object.hasOwn(starter.dataset, "localStarter") !== (chatMode === "local");
  }
  for (const control of root.querySelectorAll("[data-chat-mode]")) {
    control.setAttribute("aria-pressed", String(control.dataset.chatMode === chatMode));
    control.disabled = !!(localRun || state.stream || state.dispatching || state.codingDispatching || weatherLocationRequest || threadSelection);
  }
}
function chooseChatMode(mode) {
  if (!["auto","local","web"].includes(mode) || localRun || state.stream || mode === chatMode) return;
  stopPrivateWork();
  chatMode = mode;
  modeChosen = true;
  fw?.workspace?.changed?.();
  void routingPreferences.then(storage => storage?.saveChatMode(mode));
  if (mode === "web") chatEngine?.release();
  if (mode === "local" && localEnabled) localResume.prepare();
  checkpointDraft();
  updateComposer();
}
listen(root, "click", event => {
  const control = event.target.closest?.("[data-chat-mode]");
  if (control && !control.disabled) chooseChatMode(control.dataset.chatMode);
});
function clearLocalTurns(nextId) {
  stopPrivateWork();
  if (!restored || restored.thread !== nextId) forgetCheckpoint();
  localRun?.abort();
  localRun = activeLookup = null;
  chatEngine?.release();
  localTurns.length = 0;
}
function lastVisibleTurn() {
  const web = state.messages.at(-1), last = localTurns.at(-1);
  return last && last.afterId === web?.id ? last : web;
}
function openLocalSource(app, date) {
  if(app==="files")return fw?.workspace?.localTools?.openFiles();
  if (app === "notifications" || app === "reminders") return fw?.openDaySource?.(app);

  const day = date ? (app === "calendar" ? "#date=" : "#day=") + date : "";
  const path = "/" + app + "/" + day;
  if (fw) fw.nav.go(path);
  else window.location.assign(path);
}
function dayBriefElement(brief) {
  const card = node("section", "day-brief");
  card.append(node("h3", "", brief.title));
  if (brief.focus) card.append(node("p","local-focus",brief.focus));
  const list = node("div", "day-brief-list");
  for (const row of brief.rows) {
    const source = button("", () => openLocalSource(row.app, brief.date), "day-brief-source");
    source.title = "Open " + appNames[row.app] + " · " + brief.title;
    const icon = node("img");
    icon.src = "/apps/" + row.app + ".svg";
    icon.alt = "";
    const heading = node("span", "day-brief-heading");
    heading.append(node("strong", "", appNames[row.app]));
    if (row.meta) heading.append(node("span", "day-brief-meta", row.meta));
    source.append(icon, heading);
    for (const [index, text] of row.lines.entries()) {
      const line = node("span", "day-brief-line", text);
      if (row.unavailable || (index && row.app === "weather")) line.classList.add("muted");
      if (row.conflict && index === 1) line.classList.add("overlap");
      source.append(line);
    }
    list.append(source);
  }
  card.append(list);
  if (brief.rows.some(r=>r.compare) && fw?.localAllowed?.("rides") !== false) {
    const compare = button("Compare departures", () => {
      const row = brief.rows.find(r=>r.compare);
      if (fw?.localAllowed?.("rides") === false) return;
      openRideWatch(compare, brief.date+" "+Math.round(row.seconds/60)+" minutes", true);
    }, "local-source");
    card.append(compare);
  }
  return card;
}
const reminderEdit = input => ["complete","reschedule"].includes(input.action);
const readsRecords = input => (input.action==="assistant" && !["settings","recall","routines","explain"].includes(input.kind)) || reminderEdit(input) || (input.action==="workspace" && ["route","coach","person","free","late"].includes(input.kind)) || ["search","overview","allocation","performance","commitments","reviewMail","ridePlan","related"].includes(input.action);
const isDraft = input => reminderEdit(input) || ["reminder","event","note","mail","command","person","checklist"].includes(input.action);
const targetNames = input => (input.apps || [input.app]).map(app=>app==="rides"?"Ride planning":localAppNames[app]).join(" and ");
const localWhen = time => new Date(time).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
function localActionAllowed(input) {
  const allowed = key => fw?.localAllowed?.(key) !== false;
  if ((input.rideCheck || input.action==="ridePlan" || input.kind==="route") && !allowed("rides")) return false;
  if (input.id==="check-ride-weather" && (!allowed("weather") || !allowed("rides"))) return false;
  if (["save-route-drive","save-workout-drive","import-drive","compose-attach"].includes(input.id) && !allowed("files")) return false;
  const accessible = app => ["today","settings","hive"].includes(app) || (app==="day" ? ["weather","calendar","fitness"].some(allowed) : allowed(app));
  return (!input.apps || input.apps.every(allowed)) && (!input.scope || accessible(input.scope)) && accessible(input.app) &&
    (!isDraft(input) || allowed("drafts"));
}
let privateTask, voiceTask;
const stopPrivateWork = () => {privateTask?.abort();voiceTask?.abort();};
async function vault(current) {
  const owner=state.owner;
  const {memoryVault}=await import("../roof/local-private.js");
  return memoryVault(owner,()=>owner===state.owner && state.privateReady && localEnabled && current());
}
function speakAnswer(text) {
  voiceTask?.abort();
  const scope=voiceTask=new AbortController();
  import("../roof/local-private.js").then(({speak})=>{
    if (!scope.signal.aborted && visible() && !speak(text,scope.signal)) {
      scope.abort();
      toast("No on-device English voice is available.");
    }
  }).catch(()=>{if (!scope.signal.aborted) {scope.abort();toast("Couldn’t read this aloud.");}});
}
async function requestDictation() {
  if (voiceTask && !voiceTask.signal.aborted && $("local-dictate").getAttribute("aria-pressed")==="true") {
    voiceTask.abort(); return;
  }
  if (!visible() || !state.privateReady || chatMode!=="local" || !localEnabled || localRun) return;
  voiceTask?.abort();
  const scope=voiceTask=new AbortController();
  const mic=$("local-dictate"), field=$("prompt"), before=field.value, owner=state.owner;
  const stop=()=>scope.abort();
  mic.setAttribute("aria-pressed","true");
  mic.setAttribute("aria-label","Stop dictation");
  scope.signal.addEventListener("abort",()=>{
    mic.setAttribute("aria-pressed","false");
    mic.setAttribute("aria-label","Dictate on device");
  },{once:true});
  try {
    const {dictate}=await import("../roof/local-private.js");
    scope.signal.throwIfAborted();
    await dictate(scope.signal,toast,text=>{
      if (!visible() || state.owner!==owner || chatMode!=="local" || field.value!==before || localRun) return;
      const next=[before,text].filter(Boolean).join(" ");
      if (next.length>1200) return toast("Dictation exceeds the local message limit.");
      field.value=next;
      field.dispatchEvent(new Event("input",{bubbles:true}));
      field.focus();
    },stop);
  } catch {
    if (!scope.signal.aborted) toast("On-device dictation is unavailable. Try your keyboard microphone.");
    stop();
  }
}
listen($("local-dictate"),"click",requestDictation);

// Commentary is optional. The worker has no tool access and its prose is
// never used as a receipt, source for the next answer, or input to a write.
async function explainLocally(grounding,question,signal,current,report) {
  if (!localWriter || !(chatMode==="local" || automaticWriting) || !current()) return;
  try {
    const text=insightPrompt(grounding,question);
    if (!text) return;
    const limits=await deviceBudget();
    if (limits.low || !current()) return;
    const {createLocalChat}=await import("../roof/local-tool.js");
    if (!localWriter || !current()) return;
    chatEngine??=createLocalChat();
    const result=await chatEngine.run({task:"insight",text,idle:limits.idle},signal,report);
    if (current() && !result.partial && result.text!==grounding.facts) return result.text;
  } catch {
    // Keep the checked result when the pack or its answer is unavailable.
    signal.throwIfAborted();
  }
}

async function prepareIntelligence(input,signal,turn) {
  const current=()=>!signal.aborted && localTurns.includes(turn) && localActionAllowed(input);
  const data=async body=>{
    if (!current() || !lookupEnabled) throw Error("permission");
    const result=await api("local/data","POST",body,{signal,timeout:14000});
    signal.throwIfAborted();
    if (!current() || !lookupEnabled) throw Error("permission");
    if (result.state!=="ready") throw Error("unavailable");
    return result;
  };
  switch(input.action) {
    case "personal": {
      const rows=await (await vault(current)).edit();
      if (!rows.length) return {text:"No saved preferences. Try “Remember that I prefer morning rides”."};
      if (!localWriter) return {text:"Install Writing in Hive Local for a personalised response."};
      const facts=rows.slice(0,4).map(r=>r.text.slice(0,90));
      const answer=await explainLocally({topic:"hive",facts:facts.join("\n")},input.question,signal,current);
      return {text:answer?answer+"\n\nBased on "+facts.length+" recent preferences.":"I couldn’t verify an answer from those preferences."};
    }
    case "related": {
      const batches=await Promise.all(input.apps.map(app=>data(app==="mail"?{app,view:"recent"}:{app})));
      const items=[];
      for(let n=0;n<Math.max(...batches.map(b=>b.items.length));n++) {
        batches.forEach((batch,i)=>{if(batch.items[n]) items.push({...batch.items[n],app:input.apps[i]});});
      }
      const {selectLocalLines}=await import("../roof/local-tool.js");
      const limits=await deviceBudget();
      const ranked=!limits.low && await semanticOrder(items,input.query,selectLocalLines,signal,limits.lines,true);
      const terms=input.query.toLowerCase().split(/\s+/);
      const found=ranked || items.filter(r=>terms.some(term=>r.title.toLowerCase().includes(term)));
      return {text:ranked?"Recent titles ranked on device · Check the original for relevance.":
        "Keyword matches in recent titles. Similarity ranking is unavailable for this search.",related:found.slice(0,6)};
    }
    case "remember": return {text:"Save this preference on this device?"};
    case "memory": {
      try {
        return {text:"Only preferences you approve are saved. Training time preferences can rank verified ride options.",memories:await (await vault(current)).edit()};
      } catch {
        signal.throwIfAborted();
        return {text:"Can’t open saved preferences. Try again or clear them on this device.",locked:true};
      }
    }
    case "rules": return {text:"Today can check while InFlite is open. Suggestions never move a ride or send a message.",rules:await Promise.all(Object.keys(watchLabels).filter(k=>!input.key||k===input.key).map(async key=>({key,on:await fw?.hiveWatch?.(key)})))};
    case "plan": return {text:"Review each step separately. Nothing has been saved."};
    case "documents": return {text:"Choose "+(input.compare?"two files to compare":"a file to review")+" on this device. PDF text, TXT, Markdown and CSV are supported."};
    case "passage": {
      const results=commitments(input.passage);
      return {text:results.length?"Check the original wording before adding reminders.":"No clear requests or promises found.",results};
    }
    case "commitments": {
      const mail=await data({app:"mail",view:"follow-up"});
      return {text:mail.items.length?"Select a starred thread to check the latest incoming message.":"No starred threads awaiting a reply.",threads:mail.items};
    }
    case "reviewMail": {
      const result=await data({app:"mail",view:"draft",threadId:input.thread.id,messageId:input.thread.messageId});
      const results=commitments(result.text);
      return {text:results.length?"Possible follow-ups · "+input.thread.title:"No clear requests or promises in this message.",results};
    }
    case "assistant": case "workspace": case "performance": case "allocation": {
      const {workspaceData}=input.action==="assistant" ? await import("../roof/local-assistant.js") : await import("../roof/local-cards.js");
      if(!current())throw Error("permission");
      const extra=await workspaceData(input,{
        owner:state.owner,current,signal,data,fw,
        read:request=>{
          if(!current() || !lookupEnabled || !localActionAllowed(request))throw Error("permission");
          return readLocalApp(request,signal,()=>{},true);
        },
        schedules:async body=>{
          if(!current())throw Error("permission");
          const result=await api("local/routines","POST",body,{signal,timeout:10000});
          if(!current() || !Array.isArray(result.items))throw Error("unavailable");
          return result.items;
        },
        allowed:app=>lookupEnabled && fw?.localAllowed?.(app)!==false,
        answer:async(evidence,question)=>{
          const topic=({threads:"mail",contact:"people",drive:"files",attachment:"files"})[input.kind] || "hive";
          return explainLocally({topic,facts:evidence.join("\n").slice(0,800)},question,signal,current);
        },
        preview:day=>api("ride-watch/preview","POST",{day},{signal,timeout:20000}),
        find:async(app,q)=>{
          const editor=await fw?.workspace?.localTools?.editors();
          if(!editor || !current() || !lookupEnabled)throw Error("permission");
          return editor.find(app,q,signal,()=>current() && lookupEnabled);
        }
      });
      if(!current() || (readsRecords(input) && !lookupEnabled))throw Error("permission");
      return extra;
    }
    case "ridePlan": {
      let facts;
      const answer=await readLocalApp({app:"day",period:input.period,training:true},signal,()=>{},true,null,value=>{facts=value;});
      const {fitness,plan,calendar}=facts||{};
      if (!current() || !lookupEnabled) throw Error("permission");
      if (!plan?.options.length || fitness?.sport!=="ride" || !calendar || calendar.partial)
        return {text:answer.text+"\nNo verified ride time to add.",windows:[]};
      let memories=[];
      try { memories=await (await vault(current)).edit(); } catch {signal.throwIfAborted();}
      const {period,options}=rankWindows(plan.options,memories);
      const name=fitness.session.name || "Planned ride";
      return {text:[name+" · "+new Date(facts.range.from).toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"}),fitness.place,plan.conflict?"The first window clashes with Calendar.":"No Calendar overlap in the options below.",
        period?"Your saved "+period+" preference comes first.":"Choose a time to review in Calendar."].filter(Boolean).join("\n"),
        windows:options,rideName:name,place:fitness.place};
    }
  }
}
async function prepareLocalAction(input, signal, turn) {
  const prefs = (await routingPreferences)?.preferences();
  signal.throwIfAborted();
  if (!prefs?.enabled) throw Error("disabled");
  if (!localActionAllowed(input)) throw Error("permission");
  if (readsRecords(input) && !prefs.lookups) throw Error("lookups");
  if(input.action==="evidence") {
    const last=localTurns.find(t=>t.id===input.ref);
    if(last && (readsRecords(last.input) || !last.input.action || last.source || last.summaries) && (!prefs.lookups || !lookupEnabled))
      throw Error("lookups");
    if(!last || last.status!=="completed" || last.replaced || !localActionAllowed(last.input))
      return {text:"I don’t have a verified result for that. Tell me which app or item to check."};
    if(input.insight && last.grounding) {
      const {facts,market,movement}=last.grounding;
      const text=market?.owned ? [movement || "There isn’t a holding breakdown for this result.",
        "The figures don’t tell us why the prices moved.",
        (market.stale || market.missing) && "Some prices are stale or missing."].filter(Boolean).join(" ") : facts;
      return {text:last.items?.length ? last.answer : text,source:last.source,grounding:last.grounding,items:last.items,remaining:last.remaining,
        lines:last.lines,matches:last.matches,summaries:last.summaries};
    }
    if(last.input.action==="assistant" && last.extra?.checks){
      return {text:[last.answer,...last.extra.checks.map(row=>row.name+" · "+(row.checked?row.value.text:row.reason))].join("\n\n")};
    }
    if(last.committed)return {text:"Queued in "+localAppNames[last.input.app]+". Check the app for sync status."};
    if(isDraft(last.input) || last.input.action==="plan")return {text:"The draft is waiting for your approval. Nothing has been submitted from it."};
    if(input.more && Array.isArray(last.remaining)){
      const items=last.remaining.slice(0,6);
      const title=items.length?"More from that inbox check":"No more matches in the previews I checked.";
      return {source:last.source,items,remaining:last.remaining.slice(6),text:[title,...items.map(i=>[i.sender,i.title,i.reason,i.excerpt].filter(Boolean).join(" · "))].join("\n")};
    }
    if(input.ambiguous)return {text:"Which one do you mean? Give me its number in the list.",items:last.items,source:last.source};
    if(input.summary && last.answer)return {text:checkedHighlights(last.answer),source:last.source};
    const rows=last.items || last.matches || last.summaries || last.lines;
    if(input.index!=null && rows){
      const item=rows[input.index];
      return {text:item?[item.title,item.text,item.sub].filter(v=>typeof v==="string").join("\n")||"Only a reference is available.":"There’s no result at that position."};
    }
    if(input.question && last.answer) {
      const evidence=last.answer;
      if(last.lines && input.question==="how many are there")return {text:last.lines.length+" in the results shown.",source:last.source};
      if(last.items?.some(i=>i.sender) && /^(?:which are unread|which need a reply|what (?:needs|requires) a reply)$/.test(input.question)) {
        const unread=input.question.includes("unread");
        const items=last.items.filter(i=>unread?i.unread:/Request|Question/.test(i.reason));
        const label=unread?"Unread in the results shown":"Requests or questions in the previews shown";
        return {text:items.length?[label,...items.map(i=>i.sender+" · "+i.title+" · "+i.excerpt)].join("\n"):"No matches in the results shown.",items,source:last.source};
      }
      if(input.question.startsWith("who ") && last.items?.some(i=>i.sender))
        return {text:last.items.map(i=>[i.sender,i.address].filter(Boolean).join(" · ")).join("\n"),source:last.source};
      if(input.question.startsWith("how many") && last.items) {
        const total=input.question.includes("unread")?last.items.filter(i=>i.unread).length:last.items.length;
        if(!input.question.includes("unread") || last.items.every(i=>typeof i.unread==="boolean"))
          return {text:total+" in the results shown.",source:last.source};
      }
      const asks=commitments(evidence).filter(r=>r.kind!=="Promise" || r.due!=="No clear date");
      if(asks.length && !/else/.test(input.question))
        return {text:["From the result above",...asks.map(r=>r.text)].join("\n"),source:last.source};
    }
    if(last.items || last.brief || last.lines)return {grounding:last.grounding, text:last.answer,items:last.items,remaining:last.remaining,lines:last.lines,brief:last.brief,source:last.source,review:last.review};
    const lines=(rows||last.extra?.rows||last.extra?.matches||last.extra?.threads||last.extra?.related||last.extra?.items||[])
      .map(item=>[item.app && localAppNames[item.app],item.title,item.text,item.sub].filter(v=>typeof v==="string").join(" · ")).filter(Boolean);
    for(const d of last.extra?.plan?.sessions||[])lines.push(d.range.date+" · "+d.title+" · "+d.minutes+" min");
    return {text:[last.answer,...lines].filter(Boolean).join("\n")||"There’s no verified result to show yet.",source:last.source};
  }
  const extra=await prepareIntelligence(input,signal,turn);
  if(extra) return {text:extra.text,extra};
  if (input.action === "discard") return {text:"I’ve dismissed the draft in Hive."};
  if (input.manual) return {text:"You can finish this in " + localAppNames[input.app] + ". I haven’t changed anything."};
  if (readsRecords(input)) {
    if (!prefs.lookups) throw Error("lookups");
    if (input.action==="overview") {
      const visible=input.reuse ? localTurns.slice(0,localTurns.indexOf(turn)) : [];
      const results=await Promise.allSettled(input.apps.map(async app=>{
        if (input.reuse?.[app]) {
          const snapshot=conversationSource(visible,input,app);
          if (!snapshot) throw Error("unverified");
          return snapshot;
        }
        const request={app,period:input.period};
        if (app==="mail") request.view=input.attention?"attention":"inbox";
        if (app==="markets" && input.insight) request.view="allocation";
        if (app==="weather" && input.location) Object.assign(request,input.location);
        const result=await readLocalApp(request,signal,()=>{},false);
        const grounding=buildGrounding(request,result);
        return {app,period:input.period,text:result.text,facts:grounding?.market?.evidence || grounding?.facts,
          skip:!grounding || !!grounding.skip,location:app==="weather"?input.location:undefined};
      }));
      signal.throwIfAborted();
      if (!lookupEnabled || !localActionAllowed(input) || !localTurns.includes(turn)) throw Error("permission");
      const summaries=results.map((result,index)=>result.status==="fulfilled" ? result.value : {app:input.apps[index],text:null});
      const missing=summaries.filter(row=>!row.text).map(row=>localAppNames[row.app]);
      return {text:missing.length ? "I couldn’t check "+missing.join(" or ")+"." : targetNames(input),summaries};
    }
    const editors = await fw?.workspace?.localTools?.editors();
    if (!editors) throw Error("unavailable");
    const current = () => lookupEnabled && localTurns.includes(turn) && localActionAllowed(input);
    if (reminderEdit(input)) {
      if (input.action==="reschedule" && (!input.dueAt || input.dueAt <= Date.now())) {
        return {text:input.ambiguous ? "Did you mean "+input.ambiguous+"am or "+input.ambiguous+"pm?" : "When should I move the reminder to?"};
      }
      const matches = await editors.reminders(input,signal,current);
      return {text:matches.length ? "Select the reminder to "+(input.action==="complete" ? "complete." : "move to "+localWhen(input.dueAt)+".") :
        "I couldn’t find a matching open reminder.",matches};
    }
    const apps = input.apps || [input.app];
    const batches = await Promise.allSettled(apps.map(app=>editors.find(app,input.query,signal,current)));
    signal.throwIfAborted();
    if (!current()) throw Error("permission");
    if (batches.every(batch=>batch.status==="rejected")) throw Error("unavailable");
    let matches = batches.flatMap((batch,i)=>batch.status==="fulfilled" ?
      batch.value.slice(0,input.apps ? 3 : 8).map(item=>({...item,app:apps[i]})) : []);
    const missing = apps.filter((_,i)=>batches[i].status==="rejected").map(app=>app==="rides"?"Ride planning":localAppNames[app]);
    let semantic=false;
    if(matches.length>1) {
      const limits=await deviceBudget();
      if(!limits.low) {
        const {selectLocalLines}=await import("../roof/local-tool.js");
        const ranked=await semanticOrder(matches,input.query,selectLocalLines,signal,limits.lines);
        if (!current()) throw Error("permission");
        if (ranked) {matches=ranked;semantic=true;}
      }
    }
    const text = (semantic?"Ranked on device · ":"")+(matches.length ? "From " : "No matches available in ") + targetNames(input) + ".";
    return {text:missing.length ? text+" Couldn’t check "+missing.join(", ")+"." : text,matches};
  }
  if (input.guide && localWriter) {
    const suggested = await suggestedApps(input.guide,async task=>{
      const { createLocalChat } = await import("../roof/local-tool.js");
      signal.throwIfAborted();
      chatEngine ??= createLocalChat();
      return chatEngine.run(task,signal);
    },signal);
    return {suggested,text:"Choose an example to edit it in chat, or open an app action below."};
  }
  if (input.action === "catalog") return {text:input.scope ? "Here’s what you can do with "+localAppNames[input.scope]+"." :
    "I can plan your day, review files, remember preferences and search your apps. You confirm each change."};
  if (input.action==="person" && !input.email && !input.phone) return {text:"What’s their email address or phone number?"};
  if (input.action==="checklist") return {text:"Check the items before adding this list to Notes."};
  if (input.action==="event" && input.minutes!=null && (input.minutes<1 || input.minutes>1440))
    return {text:"How long should this event last? Choose between a minute and 24 hours."};
  if (input.action === "reminder" || input.action === "event") {
    if (!input.title) return {text:input.action === "event" ? "What’s the event called?" : "What should I remind you about?"};
    if (input.title.length>160) return {text:"The editor accepts titles up to 160 characters. Try a shorter title."};
    if (input.invalid) return {text:"That time doesn’t exist on this date. Choose another time."};
    if (input.ambiguous) return {text:"Did you mean " + input.ambiguous + "am or " + input.ambiguous + "pm?"};
    if (input.dueAt && input.dueAt <= Date.now()) return {text:"That time has passed. What time works instead?"};
    if (!input.dueAt) return {text:"What time" + (input.day ? " " + input.day : "") + "?"};
  }
  if (input.action==="reminder") return {text:"Add this reminder?"};
  if(input.lockedTime)return {text:"This is the original slot. Use Edit event or refresh the ride plan to change it."};
  if (input.action==="event" && input.repeat) return {text:"Calendar can review one occurrence. No repeats will be added."};
  if (["note","person","event"].includes(input.action)) return {text:"Save this to "+localAppNames[input.app]+"?"};
  return {text:input.action==="mail" ? "Review the draft and choose a recipient in Mail." : input.label};
}
function localActionCard(turn) {
  const input = turn.input, tools = fw?.workspace?.localTools, owner = state.owner, epoch = state.epoch;
  const card = node("section","local-action"), status = node("div","local-action-status");
  status.setAttribute("role","status");
  const current = () => visible() && state.privateReady && owner === state.owner && epoch === state.epoch &&
    localEnabled && localTurns.includes(turn) && !turn.committed && !turn.replaced && localActionAllowed(input);
  if (turn.committed) {
    const receipt=turn.receipt;
    card.setAttribute("role","status");
    card.append(node("strong","",receipt?.title || input.title || localAppNames[input.app]));
    if (input.dueAt) card.append(node("span","",localWhen(input.dueAt)));
    card.append(node("span","",receipt ? "Queued in "+localAppNames[input.app]+". Open the app to check sync." :
      "Added to the reminder queue. Check Reminders for sync status."));
    if(receipt?.undo && receipt.pending()) card.append(button("Undo queued reminder",async event=>{
      if (!visible() || !localEnabled || !localTurns.includes(turn) || !localActionAllowed(input)) return;
      event.currentTarget.disabled=true;
      try {
        if(await receipt.undo()) {
          turn.receipt=null;
          turn.committed=false;
          turn.replaced=true;
          turn.answer="Removed from the reminder queue.";
          paintLocal(turn);
        } else toast("This reminder has already started syncing. Check Reminders.");
      } catch {toast("Check Reminders for sync status.");}
    },"local-action-button"));
    card.append(button("Open "+localAppNames[input.app],()=>{
      if (!visible() || !localTurns.includes(turn) || !localActionAllowed(input)) return;
      if (receipt?.id) fw.nav.go("/"+input.app+"/#item="+receipt.id);
      else openLocalSource(input.app);
    },"local-action-button"));
    return card;
  }
  const control = (label, run) => button(label,async event => {
    const target = event.currentTarget;
    if (turn.saving || !current() || localRun || state.stream || card.getAttribute("aria-busy")==="true") return;
    target.disabled = true;
    card.setAttribute("aria-busy","true");
    status.textContent = "";
    try {
      const result = await run(event);
      if (result === false || result?.ok === false) throw Error("unavailable");
    } catch {
      if (current()) status.textContent = "That couldn’t open. Check app access and try again.";
    } finally {
      target.disabled = false;
      card.removeAttribute("aria-busy");
    }
  },"local-action-button");
  const commit = async (run,title) => {
    if (!current() || turn.saving) return;
    turn.saving = true;
    try {
      const result = await run();
      if (!result?.queued) {
        status.textContent = input.checkDate ? "Availability or conditions changed. Refresh the plan before saving." : input.rideCheck ? "This time could not be verified. Check for a new ride window." : reminderEdit(input) ? "I couldn’t update this reminder. Search again to check the latest version." :
          "Nothing was saved. Check the details and app access, then try again.";
        return;
      }
      turn.committed = true;
      turn.receipt = {...result,title};
      paintLocal(turn);
    } catch {
      if (current()) status.textContent = "I couldn’t confirm this change. Check "+localAppNames[input.app]+" before retrying.";
    } finally { turn.saving = false; }
  };
  const open = (app,key) => {
    if (!localActionAllowed({app})) return false;
    if (app === "reminders" || app === "notifications") return fw?.openDaySource ? fw.openDaySource(app) : false;
    if (app === "files") return tools ? tools.openFiles() : false;
    const path = app === "today" ? "/" : app === "settings" ? "/#settings" : "/" + app + "/" + (key ? "#" + key : "");
    if (fw) return fw.nav.go(path);
    window.location.assign(path);
  };
  const extra=turn.extra || {};
  const next=(step,label)=>{
    if (!current() || !localActionAllowed(step)) return false;
    chooseChatMode("local");
    return sendLocal(step,null,label);
  };
  const summary=(label,detail,parent=card)=>{
    const section=node("div","local-summary");
    section.append(node("strong","",label),node("div","local-action-body",detail));
    parent.append(section);
    return section;
  };
  const pin=(title,source,apps=[])=>control("Link to project",()=>next({app:"hive",action:"workspace",kind:"pin",
    title:title.slice(0,600),source,apps},"Review excerpt from "+source));
  function addFollowUps(rows,parent=card) {
    for (const row of rows) {
      const section=summary(row.kind,row.text,parent);
      section.append(node("small","",row.who+" · "+row.due));
      const draft={app:"reminders",action:"reminder",title:row.text.slice(0,160),apps:input.apps};
      if (localActionAllowed(draft)) section.append(control("Review reminder",()=>next(draft,"Remind me about this")));
    }
  }
  if (extra.render) {
    const refresh=()=>{
      for(const row of localTurns) if(row!==turn && row.input.action==="workspace" && ["goals","changes","library","grounded","coach","locked","pin"].includes(row.extra?.kind)){
        row.replaced=true;
        row.answer="Saved context updated.";
        row.extra=null;
        paintLocal(row);
      }
    };
    extra.render({input,extra,card,status,control,next,owner,open,refresh,fw,fillMailPreview,
      current:()=>current() && (!readsRecords(input) || lookupEnabled),
      done:text=>{
        if(input.kind==="recall")for(const other of localTurns){
          if(other===turn || !(other.input.kind==="recall" || other.input.action==="memory"))continue;
          other.extra=null;other.replaced=true;other.answer="Saved context updated.";paintLocal(other);
        }
        turn.answer=text;turn.extra=null;turn.replaced=true;paintLocal(turn);
      },
      go:path=>fw?.nav.go(path),ride:date=>openRideWatch(null,date,true),
      replace:()=>{turn.replaced=true;turn.answer="Updated on this device.";paintLocal(turn);}
    });
    card.append(status);
    return card;
  }
  if (input.action==="related") {
    for(const r of extra.related) {
      const row=node("div","local-summary");
      row.append(control(localAppNames[r.app]+" · "+r.title,()=>fw?.nav.go("/"+r.app+"/#"+(r.app==="mail"?"thread":"item")+"="+encodeURIComponent(r.id))),
        pin(r.title,localAppNames[r.app],[r.app]));
      card.append(row);
    }
    if(!extra.related.length) card.append(node("small","","No matches in the recent titles."));
  } else if (input.action==="personal") {
    card.append(control("Manage memories",()=>next({app:"hive",action:"memory"},"Show memories")));
  } else if (input.action==="remember") {
    card.append(node("strong","",input.fact));
    const select=node("select");
    select.setAttribute("aria-label","Keep memory for");
    for(const days of [1,7,30,90]) select.add(new Option("Keep for "+days+(days===1?" day":" days"),days,false,days===30));
    const save=control("Save memory",async()=>{
      try {
        await (await vault(current)).edit({add:input.fact,days:+select.value});
        if (current()) {
          turn.replaced=true;
          paintLocal(turn);
          await sendLocal({app:"hive",action:"memory"},null,"Show my memories");
        }
      } catch (e) {status.textContent=e.message==="full"?"Remove an older preference first.":"Couldn’t save securely on this device.";}
    });
    save.classList.add("local-confirm");
    card.append(select,save);
  } else if (input.action==="memory") {
    const refresh=async change=>{
      const rows=await (await vault(current)).edit(change);
      if(!current())return;
      for(const t of localTurns) if(t.input.action==="memory") {
        if(!t.extra) continue;
        if(t.extra.locked) t.answer=t.extra.text="Preferences cleared on this device.";
        t.extra.locked=false;
        t.extra.memories=rows;
        paintLocal(t);
      }
    };
    const rows=extra.memories?.filter(m=>m.until>Date.now())||[];
    if (!rows.length && !extra.locked) card.append(node("span","","No saved memories. Try “Remember that I prefer morning rides”."));
    for (const row of rows) {
      const section=summary(row.text,"Expires "+new Date(row.until).toLocaleDateString());
      section.append(control("Forget",()=>refresh({remove:row.id})));
    }
    if (rows.length || extra.locked) card.append(control("Forget all",event=>{
      const button=event.currentTarget;
      if(button.dataset.confirm) return refresh({clear:true});
      button.dataset.confirm="true";button.textContent="Confirm forgetting all memories";
    }));
  } else if (input.action==="rules") {
    for (const rule of extra.rules||[]) {
      const section=summary(watchLabels[rule.key],rule.on?"On":"Off");
      if(typeof rule.on==="boolean")section.append(control(rule.on?"Turn off":"Turn on",async()=>{
        if (await fw.hiveWatch(rule.key,!rule.on)===!rule.on) toast(rule.on?"Watch turned off.":"Watch enabled in Today.");
      }));
      else section.append(control("Hive settings",()=>fw?.nav.go("/#settings=hive")));
    }
  } else if (input.action==="plan") {
    input.steps.forEach((step,i)=>{
      const section=summary((i+1)+" · "+localAppNames[step.app],step.title||step.body);
      if (step.dueAt) section.append(node("small","",localWhen(step.dueAt)));
      const review=control("Review step "+(i+1),async()=>{
        if (turn.opened?.has(i)) return;
        (turn.opened??=new Set()).add(i);
        await next(step,"Review step "+(i+1));
        if (current()) paintLocal(turn);
      });
      section.append(turn.opened?.has(i)?node("span","","Opened below"):review);
    });
  } else if (input.action==="ridePlan") {
    for (const w of extra.windows||[]) {
      const draft={app:"calendar",action:"event",title:extra.rideName,dueAt:w.start,minutes:(w.end-w.start)/60000,
        apps:input.apps,rideCheck:{period:input.period,start:w.start,end:w.end,name:extra.rideName,place:extra.place,pop:w.pop,wind:w.wind}};
      if (localActionAllowed(draft)) card.append(control(w.title,()=>next(draft,"Review ride time")));
    }
    card.append(control("Open Fitness",()=>open("fitness")));
  } else if (input.action==="commitments") {
    for(const thread of extra.threads||[]) card.append(control(thread.title,()=>next({app:"hive",action:"reviewMail",apps:["mail"],thread},"Review selected message")));
    card.append(control("Open Mail",()=>open("mail")));
  } else if (["passage","reviewMail"].includes(input.action)) {
    addFollowUps(extra.results||[]);
    if(input.thread) card.append(pin([input.thread.title,...(extra.results||[]).map(r=>r.text)].join("\n"),"Mail",["mail"]));
    if (input.thread) card.append(control("Open thread",()=>fw?.nav.go("/mail/#thread="+encodeURIComponent(input.thread.id))));
    if (!card.childElementCount) return card;
  } else if (["performance","allocation"].includes(input.action)) {
    card.append(control("Open "+localAppNames[input.apps[0]],()=>open(input.apps[0])));
  } else if (input.action==="documents") {
    const picker=node("input","local-file");
    picker.type="file";picker.multiple=!!input.compare;picker.accept=".pdf,.md,.txt,.csv";picker.hidden=true;
    const pick=control(input.compare?"Choose two files":"Choose file",()=>picker.click());
    card.append(picker,pick);
    const results=node("div","local-document");
    card.append(results);
    picker.addEventListener("change",async()=>{
      const files=[...picker.files];picker.value="";
      if(!current() || !files.length)return;
      status.classList.remove("local-progress");
      if(files.length!==(input.compare?2:1)){status.textContent="Choose "+(input.compare?"two files.":"one file.");return;}
      privateTask?.abort();
      const scope=privateTask=new AbortController();
      const live=()=>current() && !scope.signal.aborted && card.isConnected;
      results.replaceChildren();pick.disabled=true;
      status.classList.add("local-progress");
      const stop=button("Stop",()=>scope.abort(),"local-action-button");
      results.append(stop);
      status.textContent="Reading on this device…";
      const timer=setTimeout(()=>scope.abort(),45000);
      try{
        const {readDocument,analyseDocument,compareDocuments}=await import("../roof/local-private.js");
        const limits=await deviceBudget();
        const docs=[];
        for(const file of files) {
          if(!live())return;
          const {text,partial}=await readDocument(file,limits,scope.signal,fw?.readPdfText);
          const doc=analyseDocument(text);
          if (!limits.low && lookupEnabled) {
            const {selectLocalLines}=await import("../roof/local-tool.js");
            const result=await selectLocalLines("highlights",doc.key.join("\n"),scope.signal).catch(()=>null);
            if(result && result.split("\n").every(line=>doc.key.includes(line))) doc.key=result.split("\n");
          }
          if(!live())return;
          docs.push(doc);
          results.append(node("strong","",file.name),node("small","",partial?"Partial · first pages or 30,000 characters":"Source highlights"),
            node("div","local-action-body",[...doc.evidence,...doc.key].join("\n")));
        }
        if(docs.length===2) compareDocuments(...docs).forEach((lines,i)=>{
          results.append(node("strong","","Only in "+files[i].name),node("div","local-action-body",lines.join("\n")||"No distinct lines found."));
        });
        if(docs.length===1) {
          addFollowUps(docs[0].actions.slice(0,3),results);
          results.append(pin([files[0].name,...docs[0].evidence,...docs[0].key].join("\n"),"Document"));
        }
        status.textContent="Check amounts and deadlines against the originals.";
        pick.textContent=input.compare?"Compare other files":"Choose another file";
      } catch(e) {
        status.classList.remove("local-progress");
        if(current())status.textContent=scope.signal.aborted?"Reading stopped.":e.message==="size"?"Choose a smaller file for this device.":"No readable text. Try a text PDF or a plain text file.";
      } finally {
        clearTimeout(timer);stop.remove();pick.disabled=false;
        if(live() && localTurns.at(-1)===turn) card.scrollIntoView({block:"nearest"});
        if(privateTask===scope) privateTask=null;
      }
    });
  } else if (turn.summaries) {
    for (const summary of turn.summaries || []) {
      const part=node("section","local-summary");
      const period = summary.period || input.period;
      const dated = period && ["weather","calendar","fitness"].includes(summary.app);
      const title=localAppNames[summary.app]+(dated?" · "+period:"");
      part.append(turn.status==="running" ? node("strong","",title) : control(title,()=>open(summary.app)),
        node("div","local-action-body",summary.text || "Unavailable. Open the app to check."));
      card.append(part);
    }
  } else if (input.action === "catalog") {
    const choices = node("div","local-choices");
    const search = node("input");
    search.type = "search";
    search.placeholder = "Find an app or action";
    search.setAttribute("aria-label",search.placeholder);
    const filter = () => {
      const q = search.value.trim().toLowerCase();
      choices.replaceChildren();
      const matches = label => label.toLowerCase().includes(q);
      if(!input.scope || input.scope==="hive") {
        for(const text of ["Show my routines","Morning briefing","Race preparation","Inbox review","Manage memory","Manage Hive settings","Review unread chats","Manage notifications","Compare files","Merge notes","Reschedule events"]) {
          const step=capabilityRequest(text,null,key=>fw?.localAllowed?.(key)!==false);
          if(step && matches(text) && localActionAllowed(step))choices.append(control(text,()=>next(step,text)));
        }
      }
      const groups=Object.entries(examples);
      if (turn.suggested) groups.sort(([a],[b])=>Number(turn.suggested.includes(b))-Number(turn.suggested.includes(a)));
      for (const [app,starters] of groups) {
        if (input.scope && input.scope!==app || !localActionAllowed({app})) continue;
        for (const text of starters) {
          if (!matches(localAppNames[app]+" "+text)) continue;
          const request=intelligenceRequest(text.trim(),null,localActionRequest)||localActionRequest(text.trim());
          if (request && !localActionAllowed(request)) continue;
          choices.append(control(text.trim()+(text.endsWith(" ") ? "…" : ""),()=>{
            if ($("prompt").value.trim()) {
              status.textContent="Your draft is still in the composer. Finish it before choosing a suggestion.";
              return;
            }
            chooseChatMode("local");
            $("prompt").value=text;
            $("prompt").dispatchEvent(new Event("input",{bubbles:true}));
            $("prompt").focus();
          }));
        }
      }
      for (const item of tools?.commands() || []) {
        if (input.scope && input.scope!==item.app) continue;
        const label = localAppNames[item.app] + " · " + item.title;
        const request = {app:item.app,id:item.id,action:"command"};
        if (matches(label) && localActionAllowed(request)) choices.append(control(label,()=>localActionAllowed(request) && item.run()));
      }
      for (const [app,name] of Object.entries(localAppNames)) {
        if (input.scope && input.scope!==app) continue;
        if (app !== "hive" && matches("Open " + name) && localActionAllowed({app})) choices.append(control("Open " + name,()=>open(app)));
      }
      if (!choices.childElementCount) choices.append(node("span","","No matching actions."));
    };
    search.addEventListener("input",filter);
    filter();
    card.append(search,choices);
  } else if (reminderEdit(input)) {
    for (const item of turn.matches || []) {
      const details = [item.dueAt && localWhen(item.dueAt),item.repeat && "Repeats "+item.repeat].filter(Boolean).join(" · ");
      const done = input.action==="complete";
      const entry = node("div","local-match");
      const confirm = control((done?"Complete “":"Move “")+item.title+"”",()=>commit(item.confirm,item.title));
      if (details) confirm.append(node("small","",details));
      if (done && item.repeat) confirm.append(node("small","","Schedules the next occurrence"));
      entry.append(confirm);
      card.append(entry);
    }
    if (!turn.matches?.length) card.append(control("Open Reminders",()=>open("reminders")));
  } else if (input.action === "settings") {
    card.append(control(input.label,()=>fw ? fw.nav.go("/#settings="+input.app) : false));
  } else if (input.action === "search") {
    for (const item of turn.matches || []) {
      const link = control(item.title,()=>lookupEnabled && item.run());
      if (item.sub || input.apps) link.append(node("small","",item.sub || localAppNames[item.app]));
      const row = node("div","local-match");
      row.append(link);
      if(item.id && ["notes","people"].includes(item.app))row.append(control("Read here",async()=>{
        if(localRun || state.stream || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(input))return;
        chooseChatMode("local");
        await sendLocal({app:item.app,view:"detail",id:item.id},null,"Read "+item.title);
      }));
      if (["notes","mail","people","files","calendar","chats"].includes(item.app)) row.append(pin(item.title,localAppNames[item.app],[item.app]));
      if (item.reply) row.append(control("Reply",()=>lookupEnabled && item.reply()));
      if (item.remind) row.append(control("Remind me",()=>lookupEnabled && item.remind()));
      card.append(row);
    }
    if (!turn.matches?.length) for (const app of input.apps || [input.app]) card.append(control("Open " + localAppNames[app],()=>open(app)));
  } else if (input.action === "command" || input.action === "open") {
    card.append(control(input.label,async ()=>{
      if (input.action === "open") return open(input.app,input.key);
      const command = tools?.commands().find(item => item.app === input.app && item.id === input.id);
      if (command) return command.run();
      const editors = await tools?.editors?.();
      return current() && editors?.command ? editors.command(input) : false;
    }));
  } else {
    const reminder = input.action === "reminder", event = input.action === "event";
    const timed = input.dueAt > Date.now();
    card.append(node("small","",({reminder:"Reminder",event:"Calendar event",mail:"Email draft",note:"Note",person:"New contact",checklist:"Checklist"})[input.action]));
    if (input.title) card.append(node("strong","",input.title));
    if (input.body) card.append(node("div","local-action-body",input.body));
    if (input.list) {
      const list=node("ul","local-action-body");
      for (const item of input.list) list.append(node("li","",item));
      card.append(list);
    }
    if (input.phone || input.email) card.append(node("span","",[input.email,input.phone].filter(Boolean).join(" · ")));
    if(input.lockedTime && input.rideCheck)card.append(control("Review ride times",()=>next({app:"hive",action:"ridePlan",apps:input.apps,period:input.rideCheck.period},"Review ride times")));
    if(event && timed && !input.rideCheck) {
      const edit=node("details","h6-details");
      const summary=node("summary","","Edit event");
      const name=node("input");name.value=input.title||"";name.maxLength=160;name.setAttribute("aria-label","Edit title");
      const start=node("input");start.type="datetime-local";start.setAttribute("aria-label","Start time");
      start.value=new Date(input.dueAt-new Date(input.dueAt).getTimezoneOffset()*60000).toISOString().slice(0,16);
      const duration=node("input");duration.type="number";duration.min=1;duration.max=1440;duration.value=eventDuration(input)/60000;duration.setAttribute("aria-label","Duration in minutes");
      edit.append(summary,name,start,duration,control("Review changes",()=>{
        const dueAt=Date.parse(start.value),minutes=duration.valueAsNumber;
        if(!name.value.trim() || !Number.isInteger(minutes) || !duration.validity.valid || !(dueAt>Date.now())) {
          status.textContent="Check the title, time and duration.";return;
        }
        const checkDate=input.checkDate && lookupBody({app:"calendar"},null,new Date(dueAt)).date;
        if(checkDate && checkDate!==input.checkDate){status.textContent="Choose a time on the reviewed day or start a new plan.";return;}
        const sent=next({...input,title:name.value.trim(),dueAt,minutes,lockedTime:false},"Review changes");
        turn.replaced=true;paintLocal(turn);
        return sent;
      }));
      card.append(edit);
    }
    const when = timed ? localWhen(input.dueAt) : input.day;
    const detail = [when, timed && event && eventDuration(input)/60000+" min",input.repeat].filter(Boolean).join(" · ");
    if (detail) card.append(node("span","",detail));
    const available=async()=>{
      if(!input.checkDate)return true;
      const controller=privateTask=new AbortController();
      try {
        const {checkEvent}=await import("../roof/local-goals.js");
        const ok=await checkEvent(input,body=>{
          if(!current() || !lookupEnabled) throw Error("permission");
          return api("local/data","POST",body,{signal:controller.signal,timeout:14000});
        });
        return ok && current() && lookupEnabled && !controller.signal.aborted;
      } finally {if(privateTask===controller)privateTask=null;}
    };
    const review = async () => {
      if(!await available()){
        status.textContent="The slot could not be verified. Refresh the plan before continuing.";
        return;
      }
      if (input.dueAt && input.dueAt <= Date.now()) {
        status.textContent = "That time has passed. Reply with a new time.";
        return;
      }
      if (reminder) return tools ? (await tools.editors()).reminder(input,()=>{
        if (!localTurns.includes(turn)) return;
        turn.committed = true;
        paintLocal(turn);
      },current) : false;
      const handoffs = fw?.workspace?.handoffs;
      if (!handoffs) return false;
      const title = (input.title || input.body || "Hive draft").split("\n")[0].slice(0,160);
      if (event) return handoffs.send("calendar","event-draft",{title,description:input.body || "",
        ...(timed ? {start:input.dueAt,end:input.dueAt+eventDuration(input),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone} : {})});
      if (input.app === "notes") return handoffs.send("notes","note-draft",{title,text:input.body});
      return handoffs.send("mail","text",{subject:"Hive draft",text:input.body});
    };
    const label = ({reminder:"Add reminder",event:"Add event",note:"Save note",checklist:"Save checklist",person:"Add contact"})[input.action];
    const durationOK = !event || input.minutes == null || input.minutes>=1 && input.minutes<=1440;
    const canSave = label && tools && durationOK && (!event || !input.repeat) && (!(event || reminder) || timed) &&
      (input.action!=="person" || input.email || input.phone) && (input.action!=="checklist" || input.list.length);
    if (!input.lockedTime && durationOK && !(input.title?.length>160) && !input.invalid && !input.ambiguous && (!input.dueAt || timed) && (input.title || input.body)) {
      if (canSave) {
        const title = input.title || input.body?.split("\n")[0].slice(0,160);
        const save = control(label,()=>commit(async()=>{
          if(!await available())return false;
          if (input.rideCheck) {
            const check=input.rideCheck, controller=privateTask=new AbortController();
            let facts;
            try {
              await readLocalApp({app:"day",period:check.period,training:true},controller.signal,()=>{},true,null,value=>{facts=value;});
              if (!current() || !lookupEnabled || (facts?.fitness?.session?.name||"Planned ride")!==check.name ||
                facts?.fitness?.sport!=="ride" || facts.fitness.place!==check.place ||
                !facts.plan?.options.some(w=>w.start===check.start && w.end===check.end && w.pop===check.pop && w.wind===check.wind)) return false;
            } finally {if(privateTask===controller) privateTask=null;}
          }
          return (await tools.editors()).save({...input,title},current);
        },title));
        save.classList.add("local-confirm");
        card.append(save);
      }
      if (!["person","checklist"].includes(input.action))
        card.append(control(reminder ? "Review reminder" : "Review in " + localAppNames[input.app],review));
    }
  }
  card.append(status);
  return card;
}
function assistantLabel() {
  const mark = node("span", "assistant-label");
  mark.append(node("span", "sr-only", "Hive"));
  return mark;
}
function labelAnswerButton(control, icon, label) {
  const symbol = $("answer-icons").content.querySelector('[data-symbol="' + icon + '"] svg');
  control.classList.add("answer-command");
  control.title = label;
  control.setAttribute("aria-label", label);
  control.replaceChildren(symbol.cloneNode(true), node("span", "", label));
}
function copyAnswer(text) {
  const control = button("", async () => {
    try { await navigator.clipboard.writeText(text); toast("Answer copied."); }
    catch { toast("Select the answer to copy it."); }
  });
  labelAnswerButton(control, "copy", "Copy answer");
  return control;
}
function answerDestinations(actions, links) {
  if (!links.childElementCount) return;
  const group = node("details", "local-share");
  group.append(node("summary", "", "Use answer"), links);
  group.addEventListener("toggle", () => {
    if (group.open && group.isConnected) group.scrollIntoView({ block: "nearest" });
  });
  actions.append(group);
}
function fillMailPreview(main,item) {
  const meta=node("span","local-mail-meta");
  meta.append(node("strong","",item.sender),node("small","",item.when));
  main.append(meta,node("strong","local-mail-title",item.title));
  if(item.reason)main.append(node("span","local-mail-reason",item.reason));
  if(item.excerpt)main.append(node("span","local-mail-excerpt",item.excerpt));
}
function localMessageElement(turn) {
  const group = node("section", "turn");
  group.dataset.device = turn.id;
  if (turn.status === "running") group.setAttribute("aria-busy", "true");
  const user = node("article", "message user");
  user.append(node("div", "message-content", turn.prompt));
  const assistant = node("article", "message assistant"), heading = node("div", "message-heading");
  const reading = turn.input.action==="assistant" && readsRecords(turn.input) ? "Checking "+targetNames(turn.input)+"…" : turn.input.action ? "Preparing locally…" : turn.input.app === "day" ? "Checking your day…" : turn.input.app ? "Checking " + appNames[turn.input.app] + "…" : "Working locally…";
  const badge = node("span", "message-status", turn.status === "running" ? turn.progress || reading : turn.status === "partial" ? "Local · Partial" : "Local");
  badge.dataset.status = turn.status;
  heading.append(assistantLabel(), badge);
  assistant.append(heading);
  const insight=!turn.replaced && turn.insight;
  const answer=insight && turn.grounding?.movement && !turn.input.action ?
    turn.answer.replace("\n"+turn.grounding.movement,"") : turn.answer;
  const spoken=turn.summaries && insight ? insight : insight ? insight+"\n\n"+answer : answer;
  if (insight) assistant.append(node("div","message-content local-insight",insight));
  if (turn.summaries && ["running","completed"].includes(turn.status) && !turn.replaced) {
    const card=localActionCard(turn);
    if (insight) {
      const details=node("details","local-evidence");
      details.append(node("summary","",turn.summaries.map(r=>localAppNames[r.app]).join(" · ")),card);
      assistant.append(details);
    } else {
      assistant.append(node("div","message-content",turn.answer));
      assistant.append(card);
    }
  } else if (turn.brief) assistant.append(dayBriefElement(turn.brief));
  else if (turn.answer) {
    const content = node("div", "message-content");
    if (turn.items?.length) {
      const app = turn.input.app;
      content.append(node("strong","",turn.answer.split("\n")[0]));
      const list = node("div","local-references");
      for (const item of turn.items) {
        const row = node("div","local-reference");
        const open = () => {
          if (!item.id) return openLocalSource(app);
          const path = "/" + app + "/#" + (app === "mail" ? "thread=" : "item=") + encodeURIComponent(item.id);
          if (fw) fw.nav.go(path); else window.location.assign(path);
        };
        const inbox=app==="mail" && typeof item.sender==="string";
        const canRead=item.id && (app==="mail" && item.messageId || ["notes","people"].includes(app));
        const detail=async()=>{
          if(localRun || state.stream || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
          const request=app==="mail"?{app,view:"message",threadId:item.id,messageId:item.messageId}:{app,view:"detail",id:item.id};
          chooseChatMode("local");
          await sendLocal(request,null,"Read "+item.title);
        };
        if(inbox) {
          row.classList.add("local-mail-item");
          const main=button("",canRead ? detail : open,"local-mail-read");
          main.title = canRead ? "Read in Hive" : "Open in Mail";
          main.append(node("span", "sr-only", main.title));
          fillMailPreview(main,item);
          row.append(main);
          if (canRead) {
            const external = button("", open, "mail-shortcut");
            external.title = "Open in Mail";
            external.setAttribute("aria-label", "Open in Mail · " + item.title);
            const icon = node("img");
            icon.src = "/apps/mail.svg";
            icon.alt = "";
            icon.width = icon.height = 24;
            external.append(icon);
            row.append(external);
          }
        } else {
          row.append(button(item.title,canRead?detail:open));
          if(canRead)row.append(button("Read here",detail,"local-source"));
        }
        if (canRead && !inbox)row.append(button("Open in "+localAppNames[app],open,"local-source"));
        if (!inbox && app === "mail" && item.messageId && fw?.localAllowed?.("drafts") !== false) {
          row.append(button("Draft locally", async event => {
            if (localRun || state.stream || !localTurns.includes(turn)) return;
            if (!localWriter) return showPanel("local",event.currentTarget,"",null,true);
            chooseChatMode("local");
            await sendLocal({app,view:"draft",threadId:item.id,messageId:item.messageId},null,"Draft a reply to “" + item.title + "”");
          },"local-source"));
        }
        if (turn.status==="running" && canRead) {
          for (const control of row.querySelectorAll("button:not(.mail-shortcut)")) control.disabled=true;
        }
        list.append(row);
      }
      content.append(list);
    } else if (turn.source && turn.answer.includes("\n")) {
      const [title, ...lines] = answer.split("\n");
      content.append(node("strong", "", title), "\n" + lines.join("\n"));
    } else if (turn.extra?.routineReport && !turn.replaced) {
      const {title,detail}=turn.extra.routineReport;
      content.classList.add("routine-head","routine-report");
      content.dataset.routine=turn.input.kind;
      const label=node("div","routine-label");
      label.append(node("h2","",title),node("small","",detail));
      content.append(label);
    } else if (turn.extra?.kind === "routines" && !turn.replaced) {
      content.classList.add("routine-heading");
      content.append(node("h2", "", turn.answer));
      const count = turn.extra.list?.length;
      if (count) content.append(node("small", "", count + " scheduled"));
    } else if (!turn.input.app) renderAnswer(content,turn.answer,[]);
    else if (turn.committed || ["command","open"].includes(turn.input.action) && !turn.input.manual) content.hidden = true;
    else content.textContent = turn.answer;
    if (turn.status==="running" && turn.grounding && turn.extra && !turn.input.insight && turn.grounding.facts!==turn.answer)
      content.textContent=turn.grounding.facts;
    if (insight && turn.input.insight) {
      const details=node("details","local-evidence");
      details.append(node("summary","","Source details"),content);
      assistant.append(details);
    } else assistant.append(content);
  }
  if (!turn.summaries && turn.input.action && !["discard","evidence"].includes(turn.input.action) && turn.status === "completed") {
    if (!turn.replaced) assistant.append(localActionCard(turn));
  }
  if (turn.error) assistant.append(node("p", "message-error", turn.error));
  const actions = node("div", "message-actions");
  const mailLinks = turn.input.app === "mail" && turn.items?.length && turn.items.every(item => item.sender && item.id);
  if (turn.source && !mailLinks) {
    const source = button(turn.source, () => openLocalSource(turn.input.app), "local-source");
    source.setAttribute("aria-label", "Open InFlite " + turn.source);
    const icon = node("img");
    icon.alt = "";
    const iconName=turn.input.app==="chats"?"chat":turn.input.app;
    icon.src = ["notifications","reminders"].includes(iconName) ? "/hive.svg" : "/apps/" + iconName + ".svg";
    source.prepend(icon);
    actions.append(source);
  }
  if (turn.remaining?.length && turn.status==="completed") {
    actions.append(button("Show more ("+turn.remaining.length+")",async()=>{
      if(localRun || state.stream || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
      chooseChatMode("local");
      await sendLocal({app:"mail",action:"evidence",ref:turn.id,more:true},null,"Show more");
    }));
  }
  if(turn.status==="completed" && turn.input.app==="mail" && turn.input.view==="message" && turn.input.threadId && turn.input.messageId) {
    actions.append(button(turn.reply?"Review & send":"Read thread & reply",()=>{
      if(localRun || state.stream || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
      const {threadId,messageId}=turn.input;
      chooseChatMode("local");
      return sendLocal(assistantStep("threads",{threadId,messageId,draft:turn.reply?turn.answer:""}),null,"Review this conversation");
    }));
  }
  if (turn.input.view==="message" && !turn.reply && turn.status==="completed" && fw?.localAllowed?.("drafts")!==false && turn.answer.includes("\n")) {
    actions.append(button("Draft locally",async event=>{
      if(localRun || state.stream || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
      if(!localWriter)return showPanel("local",event.currentTarget,"",null,true);
      const {threadId,messageId}=turn.input;
      chooseChatMode("local");
      await sendLocal({app:"mail",view:"message",threadId,messageId,reply:true},null,"Draft a reply");
    }));
  }
  if (turn.reply && fw?.workspace?.handoffs) {
    actions.append(button("Review reply in Mail",event=>busy(event.currentTarget,async()=>{
      if (!localTurns.includes(turn) || fw.localAllowed?.("mail") === false || fw.localAllowed?.("drafts") === false) return;
      const {threadId,messageId} = turn.input;
      const result = await fw.workspace.handoffs.send("mail","mail-reply",{threadId,messageId,text:turn.answer});
      if (result?.ok === false || result === false) toast("Open Mail to review the draft.");
    })));
  }
  if (turn.needsPlace && turn.input.clarify === "confirm") {
    actions.append(button("Check Weather", () => {
      if (localRun || state.stream || state.dispatching || threadSelection || !localTurns.includes(turn)) return;
      chooseChatMode("local");
      const { clarify, ...confirmed } = turn.input;
      void sendLocal(confirmed, turn);
    }));
  } else if (turn.answer && (!turn.input.action || insight)) actions.append(copyAnswer(spoken));
  if (turn.status==="completed" && turn.answer && !turn.committed && (insight || !turn.input.action || ["performance","allocation","ridePlan"].includes(turn.input.action)) && window.speechSynthesis?.getVoices?.().some(v=>v.localService && /^en[-_]/i.test(v.lang))) {
    const read=button("Read aloud",()=>{
      if (!visible() || !localEnabled || !localTurns.includes(turn)) return;
      if (read.getAttribute("aria-label")==="Stop reading") return voiceTask?.abort();
      speakAnswer(spoken);
      labelAnswerButton(read, "silence", "Stop reading");
      const reset=()=>labelAnswerButton(read, "speaker", "Read aloud");
      for (const event of ["abort","finished"]) voiceTask.signal.addEventListener(event,reset,{once:true});
    });
    labelAnswerButton(read, "speaker", "Read aloud");
    actions.append(read);
  }
  if (turn.status==="completed" && !turn.input.app && turn.answer) {
    actions.append(button("Save context",()=>{
      if (!visible() || !localEnabled || !localTurns.includes(turn) || localRun || state.stream) return;
      chooseChatMode("local");
      void sendLocal({app:"hive",action:"workspace",kind:"pin",title:turn.answer.slice(0,600),source:"Local chat",apps:[]},null,"Review saved context");
    }));
  }
  if (!turn.input.app && turn.fromComposer && (turn.error || turn.status==="partial" || /(?:don.t (?:know|have access)|can.t (?:answer|access)|not sure)/i.test(turn.answer||""))) {
    actions.append(button("Review in Web",()=>{
      if(!visible() || !localTurns.includes(turn) || state.context.length || state.workspaceContext.length || state.codingContinuation ||
        state.codingRestart || localRun || state.stream || $("prompt").value.trim())return toast("Finish the current draft or clear attached context first.");
      chooseChatMode("web");
      $("prompt").value=turn.prompt;
      resizePrompt();updateComposer();$("prompt").focus();
      toast("Only the question was copied. Review before sending to Web.");
    }));
  }
  if (turn.status === "completed" && !turn.input.app && turn.answer && fw?.workspace?.handoffs) {
    const links = node("div", "message-actions");
    for (const [app,label,max] of [["notes","Save to Notes",64000],["mail","Draft in Mail",16000],["calendar","Plan in Calendar",4000]]) {
      const draft = {app,action:app==="calendar" ? "event" : app==="notes" ? "note" : "mail",body:turn.answer,title:turn.prompt.slice(0,150)};
      if (turn.answer.length > max || !localActionAllowed(draft)) continue;
      links.append(button(label,()=>{
        if (!localTurns.includes(turn) || !visible() || !localEnabled || !localActionAllowed(draft)) return;
        chooseChatMode("local");
        void sendLocal(draft,null,label);
      }));
    }
    if(turn.answer.length<=30000 && localActionAllowed({app:"files"}) && localActionAllowed({app:"drafts"}))links.append(button("Save to Files",()=>{
      if(!visible() || !localEnabled || !localTurns.includes(turn) || !localActionAllowed({app:"files"}))return;
      chooseChatMode("local");
      void sendLocal(assistantStep("drive",{body:turn.answer}),null,"Review document in Files");
    }));
    answerDestinations(actions, links);
  }
  if (turn.error || (turn.brief && turn.status !== "running")) actions.append(button(turn.brief ? "Refresh brief" : "Retry locally", async () => {
    if (localRun || state.stream || state.dispatching || threadSelection || !localTurns.includes(turn)) return;
    chooseChatMode("local");
    if (turn.status === "interrupted") {
      if (!localWriter) await refreshWriting();
      if (localRun || disposed || !localTurns.includes(turn)) return;
      const request = localRequest(turn.prompt, null);
      if (!request || typeof request === "string" || needsLocalSetup(request)) return showPanel("local", null, "", null, true);
      void sendLocal(request, turn);
    } else void sendLocal(turn.input, turn);
  }));
  if (turn.review) {
    const note = node("p", "field-help", turn.review);
    if (mailLinks) actions.prepend(note);
    else assistant.append(note);
  }
  if (actions.childElementCount) assistant.append(actions);
  group.append(user, assistant);
  return group;
}
function paintLocal(turn, latest = false) {
  const container = $("messages");
  const scroll = latest || isAtLatest(container);
  const current = container.querySelector('[data-device="' + turn.id + '"]');
  if (!localTurns.includes(turn)) return;
  if (current) current.replaceWith(localMessageElement(turn));
  else {
    container.querySelector(".welcome, .empty-conversation")?.remove();
    container.insertBefore(localMessageElement(turn), $("thread-runs") || $("coding-runs"));
  }
  if (scroll) {
    jumpToLatest();
    // Start long app answers at the first result rather than the last card.
    if(turn.status==="completed" && turn===localTurns.at(-1) && (turn.items?.length || turn.input.action==="assistant" || turn.input.view==="message" || turn.input.view==="detail")){
      const body=container.querySelector('[data-device="'+turn.id+'"] .message.assistant');
      if(body && body.clientHeight>container.clientHeight)
        container.scrollTop+=body.getBoundingClientRect().top-container.getBoundingClientRect().top-8;
      updateLatestControl();
    }
  } else updateLatestControl();
}
async function readLocalApp(input, signal, report, refresh, preview, observe) {
  const [storage, { localAppAnswer, createDayStore }] = await Promise.all([routingPreferences, import("../roof/local-answers.js")]);
  signal.throwIfAborted();
  const prefs = storage?.preferences();
  if (!prefs?.enabled) throw Error("disabled");
  if (!prefs.lookups) throw Error("lookups");
  const ensureEnabled = () => {
    signal.throwIfAborted();
    const current = storage.preferences();
    if (!current.enabled || !current.lookups) throw Error("lookups");
  };
  const shellOwner = fw?.session?.user?.id;
  if(input.app==="files"){
    if(!fw?.workspace?.localTools?.editors || !localActionAllowed(input))throw Error("permission");
    const editors=await fw.workspace.localTools.editors();
    const files=await editors.recentFiles(signal);
    ensureEnabled();
    const items=files.map(f=>({title:f.title+(f.at?" · "+shortDate(f.at):"")}));
    return {source:"Files",items,review:items.length?"Names and dates only.":undefined,text:[items.length?"Recent files":"No recent files.",...items.map(f=>f.title)].join("\n")};
  }
  return localAppAnswer(input, {
    weather: shellOwner && fw.weatherSummary,
    dated:true, refresh, preview, observe, store:fw?.localStore?.(createDayStore), allowed:fw?.localAllowed,
    notifications:fw?.notificationSummary,
    run: localWriter && (chatMode === "local" || automaticWriting) ? async (task,scope) => {
      const { createLocalChat } = await import("../roof/local-tool.js");
      ensureEnabled();
      scope.throwIfAborted();
      chatEngine ??= createLocalChat();
      return chatEngine.run(task,scope,report);
    } : null,
    verify: async (_, signal, timeout) => {
      ensureEnabled();
      const session = await api("session", "GET", undefined, { signal, timeout, shellOwner });
      ensureEnabled();
      if (fw.session.user.id !== shellOwner || !session.signedIn || !session.available || session.owner !== state.owner)
        throw Error("session");
    },
    locate: approximateWeatherLocation, signal, report, units: ["weather","day"].includes(input.app) ? storage.weatherUnits() : {},
    read: (body, signal, timeout) => {
      ensureEnabled();
      return api("local/data", "POST", body, { signal, timeout });
    },
  });
}
async function sendLocal(input, retry, actionPrompt) {
  if (!state.privateReady || !state.owner || localRun || state.stream || threadSelection || disposed) return;
  const controller = localRun = new AbortController();
  if (input.app) activeLookup = controller;
  const turn = retry || { id:uuid(), prompt:actionPrompt || $("prompt").value.trim(), input, afterId:state.messages.at(-1)?.id };
  if (!retry || turn.status === "interrupted") {
    turn.canRestoreAnswer = !input.app && (!input.previous || !!lastVisibleTurn()?.canRestoreAnswer);
  }
  if (!retry) {
    turn.fromComposer = !actionPrompt;
    localTurns.push(turn);
    if (!state.activeId) setConversationTitle("Local chat", { localOnly: true });
    if (!actionPrompt) { recoveryHint = ""; $("prompt").value = localDraft = ""; saveDraft(); resizePrompt(); }
  }
  Object.assign(turn, { input, status:"running", progress:"", error:"", answer:"", insight:"", summaries:null, grounding:null, review:"", source:"", brief:null, items:null, reply:false, needsPlace:false });
  const report = progress => {
    if (!disposed && localRun === controller && !controller.signal.aborted) {
      turn.progress = progress;
      paintLocal(turn);
    }
  };
  paintLocal(turn, !retry); updateComposer();
  try {
    if (turn.fromComposer) {
      // Never store the routed input. It may contain app data, previous
      // answers or other context that the user did not type.
      recentRequest = { prompt:turn.prompt };
      await checkpoint();
      controller.signal.throwIfAborted();
    }
    let result;
    if (input.action) result = await prepareLocalAction(input,controller.signal,turn);
    else if (input.app) result = await readLocalApp(input, controller.signal, report, !!retry, brief => {
      if (controller.signal.aborted || localRun !== controller) return;
      turn.brief = brief;
      report("Prioritising on this device…");
    });
    else if (input.instant) {
      if (!(await routingPreferences)?.preferences().enabled) throw Error("disabled");
      const answer = builtIn(input);
      result = { text:answer.result, review:answer.review };
    }
    else {
      const { createLocalChat } = await import("../roof/local-tool.js");
      controller.signal.throwIfAborted();
      chatEngine ??= createLocalChat();
      const limits=await deviceBudget();
      result = await chatEngine.run({...input,idle:limits.idle}, controller.signal, report);
    }
    controller.signal.throwIfAborted();
    turn.answer = input.summary && !input.action ? checkedHighlights(result.text) : result.text;
    turn.review = result.review;
    turn.source = result.source;
    turn.brief = result.brief;
    turn.items = result.items;
    turn.lines = result.lines;
    turn.remaining = result.remaining;
    turn.matches = result.matches;
    turn.summaries = result.summaries;
    turn.suggested = result.suggested;
    turn.extra = result.extra;
    if (input.revision && !retry) {
      const previous = localTurns.at(-2);
      if (previous && (previous.input.action === input.action || input.action === "discard") && !previous.committed) {
        previous.replaced = true;
        paintLocal(previous);
      }
    }
    turn.reply = result.reply;
    turn.needsPlace = result.needsPlace;
    const prior=input.ref && localTurns.find(t=>t.id===input.ref && t.afterId===turn.afterId);
    turn.grounding = withDialogue(result.grounding || buildGrounding(input,result),prior,input.period);
    if (turn.grounding) {
      const {market,movement,described}=turn.grounding;
      if (market && input.app==="markets" && !input.action && movement) {
        const previous=localTurns.find(t=>t.id===input.ref)?.grounding?.market;
        if (previous && previous.change!==market.change) turn.answer="Markets has updated since the previous answer.\n"+turn.answer;
        turn.answer+="\n"+movement;
        if (input.ref) turn.answer+=" The figures don’t tell us why the prices moved.";
      }
      if (localWriter && (input.insight || !described && input.action!=="evidence")) {
        const current=()=>!controller.signal.aborted && localRun===controller && localTurns.includes(turn) &&
          localEnabled && localActionAllowed(input) && (!readsRecords(input) || lookupEnabled);
        report("Thinking locally…");
        try {
          const question=input.action==="passage" ? "Which commitments and requests stand out?" : turn.prompt;
          turn.insight=await explainLocally(turn.grounding,question,controller.signal,current,report);
          controller.signal.throwIfAborted();
        } catch(error) {
          // Stop can cancel optional prose after the read has succeeded.
          // Revocation and account switches still clear the entire turn.
          if (!controller.signal.aborted || !localTurns.includes(turn) || !localEnabled || !localActionAllowed(input)) throw error;
          turn.insight="";
        }
      }
    }
    turn.status = result.partial ? "partial" : "completed";
  } catch (error) {
    turn.brief = null;
    turn.status = controller.signal.aborted ? "cancelled" : "failed";
    turn.error = controller.signal.aborted ? "Stopped on this device." :
      error.message === "unverified" ? "I don’t have a confirmed result. Ask me to check an app directly. Changes need your approval in a preview." :
      error.message === "disabled" ? "Turn on on-device tools in Hive Local." :
      error.message === "permission" ? "This source is off in Settings → Hive." :
      error.message === "missing" ? "Install Writing in Hive Local to prepare a reply." :
      input.view === "draft" ? "I couldn’t verify a local draft. Open Mail to review this thread." :
      error.message === "lookups" ? "Turn on Check InFlite data in Hive Local to use this lookup." :
      error.message === "calculation" ? "Use two numbers and one operator, such as 72 ÷ 4." :
      ["memory","remember"].includes(input.action) ? "Encrypted memory isn’t available in this browser." :
      input.action==="reviewMail" ? "This message may have changed or be too long. Open Mail to check it." :
      input.action && readsRecords(input) ? "Couldn’t verify the latest data from "+targetNames(input)+". Check your connection or try again." :
      input.action ? "I couldn’t open " + localAppNames[input.app] + ". Try again in InFlite." :
      input.app && (error.message === "offline" || navigator.onLine === false) ? "You’re offline. Reconnect to check " + appNames[input.app] + "." :
      input.app && error.name === "AbortError" ? appNames[input.app] + " took too long to respond. Try again." :
      input.app === "day" ? "I couldn’t check your day. Try again in a moment." :
      input.app === "weather" ? "I couldn’t load the forecast" + (input.place ? " for " + input.place : "") + ". Try again in a moment." :
      input.app && error.message === "unavailable" ? "I couldn’t load the " + appNames[input.app] + " summary. Please try again later." :
      input.app ? "I couldn’t reach " + appNames[input.app] + ". Check your connection and try again." :
      chatEngine?.explain(error) || "Hive Local could not load. Nothing was sent to Web.";
  } finally {
    if (!disposed && localRun === controller) {
      localRun = activeLookup = null;
      if (turn.fromComposer && recentRequest?.prompt === turn.prompt) {
        if (turn.answer && turn.canRestoreAnswer) {
          recentRequest = { prompt:turn.prompt, answer:turn.answer, status:turn.status, review:turn.review };
        } else if (turn.status === "cancelled" || (input.app && turn.answer)) recentRequest = null;
        else recentRequest = { prompt:turn.prompt, status:turn.status };
        void checkpoint();
      }
      paintLocal(turn); updateComposer();
      $("toast").textContent = turn.status === "partial" ? "Partial reply. Ask for a shorter answer." :
        turn.answer ? "Local answer ready." : turn.error;
    }
  }
}

// Discover the writing capability from its verified marker, without starting
// an inference worker. A missing or removed pack cannot trigger a download.
async function refreshWriting() {
  const revision = ++catalogRevision, epoch = state.epoch;
  const current = () => !disposed && epoch === state.epoch && revision === catalogRevision;
  let route = null, automatic = false;
  try {
    if (state.privateReady && state.owner && window.WebAssembly && window.Worker && navigator.locks && window.caches && await caches.has("inflite-hive-weights")) {
      const [storage, {model}, router] = await Promise.all([
        import("../roof/local-storage.js"), import("../roof/local-model.js"), import("../roof/local-router.js"),
      ]);
      const prefs = storage.preferences();
      if (prefs.enabled && await storage.entry(model)) { route = router.writingRequest; automatic = prefs.automatic; }
    }
  } catch {}
  if (current() && (localWriter !== route || automaticWriting !== automatic)) {
    localWriter = route; automaticWriting = automatic;
    if (!localWriter) { if (!activeLookup) localRun?.abort(); chatEngine?.release(); }
    updateComposer();
  }
}
listen(window, "hive-local-catalog", refreshWriting);
function refreshLocalSettings() {
  void routingPreferences.then(storage => {
    if (disposed) return;
    const prefs = storage?.preferences();
    if (localEnabled !== !!prefs?.enabled) {
      localEnabled = !!prefs?.enabled;
      fw?.workspace?.changed?.();
    }
    lookupEnabled = localEnabled && prefs.lookups;
    if (!localEnabled) forgetCheckpoint();
    else checkpointDraft();
    if (!lookupEnabled) activeLookup?.abort();
    updateComposer();
  });
  void refreshWriting();
}
function clearAppResults() {
  stopPrivateWork();
  activeLookup?.abort();
  for (let i=localTurns.length-1;i>=0;i--) if (localTurns[i].input.app) localTurns.splice(i,1);
  if (state.privateReady && !disposed) renderMessages();
}
fw?.on?.("apps", () => {
  if (activeLookup || localTurns.some(turn=>turn.input.app)) clearAppResults();
});
listen(window, "inflite:preference", event=>{
  if (["links","hive"].includes(event.detail?.app)) clearAppResults();
});
listen(window, "hive-local-settings", () => { clearAppResults(); refreshLocalSettings(); });
listen(window, "storage", event => {
  if (!event.key || event.key.startsWith("ifl:hive:goals:1:") || event.key.startsWith("ifl:hive:memory:1:") || event.key === "inflite-hive-local-preferences" || /^ifl:display:v2:.*:(links|hive):/.test(event.key)) {
    clearAppResults(); refreshLocalSettings();
  }
});
listen(window, "focus", refreshWriting);

// Explicit local commands are intercepted before context lookup, coding,
// background dispatch or provider setup. Never reroute them on failure.
function localRequest(message = $("prompt").value.trim(), previous = recoveryHint ? null : lastVisibleTurn()) {
  if (/^\/local(?:\s|$)/i.test(message)) return message.slice(6).trim();
  if (chatMode === "web") return null;
  const direct = chatMode === "local";
  const completed = previous?.status === "completed" ? previous : null;
  if (direct || (!state.context.length && !state.workspaceContext.length && !state.codingContinuation && !state.codingRestart)) {
    const prior = localTurns.includes(completed) && !completed.saving && !completed.committed && !completed.replaced ? completed : null;
    const command=capabilityRequest(message,prior,app=>fw?.localAllowed?.(app)!==false);
    if(command && (direct || localEnabled && !$("fitness-consent").checked))return command;
    if (direct || localEnabled && !$("fitness-consent").checked) {
      const conversation=conversationRequest(message,prior ? localTurns : []);
      if (conversation) return conversation;
    }
    const evidence=resultFollowUp(message,localTurns.includes(completed)?completed:null);
    if(evidence && (direct || localEnabled && !$("fitness-consent").checked && localTurns.includes(completed)))return evidence;
    const request=directRead(message);
    if(request && (direct || localEnabled && !$("fitness-consent").checked)) {
      if(request.attention) {
        request.apps=request.apps.filter(app=>localActionAllowed({app}));
        if(!request.apps.length)return {app:"hive",action:"evidence"};
      }
      const standard=localDataRequest(message,completed?.input,completed?.needsPlace);
      if(request.app==="files" || request.app==="chats")return request;
      if(request.app==="mail" || request.attention || !standard)return request;
      if(standard.app===request.app)return standard;
    }
    const intent = intelligenceRequest(message,prior?.input,localActionRequest);
    const action = intent || localActionRequest(message,prior);
    const automatic = localEnabled && !$("fitness-consent").checked && !/^write /i.test(message) &&
      ["overview","reminder","event","note","discard","checklist","person","remember","memory","personal","plan","workspace","rules","allocation","performance","related","documents","passage","commitments","ridePlan"].includes(action?.action);
    if (action && (direct || automatic)) return action;
    const lookup = localDataRequest(message, completed?.input, completed?.needsPlace);
    if (lookup && (direct || lookup.app === "day" || ["notifications","reminders","mail","people","notes"].includes(lookup.app))) return lookup;
  }
  if (direct) {
    if (message && message.length <= 1200) {
      const route = routeLocal("auto", message);
      if (["calculate","dates"].includes(route.task)) return { ...route, instant:true };
    }
  }
  if (localWriter && (direct || automaticWriting && !state.context.length && !state.workspaceContext.length && !$("fitness-consent").checked && !state.codingContinuation && !state.codingRestart)) {
    const writing = localWriter(message, completed?.input?.app ? "" : completed?.answer || "");
    if (writing) return writing;
  }
  if (direct) {
    const prior = completed && !completed.input?.app && completed.prompt?.length + completed.answer?.length <= 1200
      ? { prompt:completed.prompt, answer:completed.answer } : undefined;
    return { task:"chat", text:message, previous:prior };
  }
  return /^(?:check tone|tone|check spelling|spell[ -]?check|proofread|find dates|extract dates|key sentences|summari[sz]e|title|calculate)\s*:/i.test(message)
    || /^calculate\s+[-+]?\d/i.test(message) ? message : null;
}
function needsLocalSetup(input) {
  if (input.action && !readsRecords(input)) return !localEnabled;
  return input.app ? !lookupEnabled : input.instant ? !localEnabled : !localWriter;
}
function updateComposer() {
  if (weatherLocationRequest && !weatherLocationRequest.current()) weatherLocationRequest.controller.abort();
  const ready = state.privateReady && !threadSelection && state.health?.storage?.ready && state.health?.provider?.keySaved && state.health?.provider?.decryptable !== false && !state.conversation?.archived;
  const hasPrompt = !!$("prompt").value.trim();
  const intent = turnIntent();
  const request = localRequest(), local = request !== null;
  const onDevice = chatMode === "local";
  const setupLocal = onDevice && request !== null && typeof request === "object" && needsLocalSetup(request);
  const tooLong = onDevice && $("prompt").value.trim().length > 1200;
  showChatMode();
  const code = !local && hasPrompt && codeRequested(intent);
  const ride = state.privateReady && !!state.owner && !threadSelection && isRideRequest();
  $("send").disabled = (local ? !state.privateReady || !state.owner || !!threadSelection : !ready && !ride) || !!state.stream || !!weatherLocationRequest || state.dispatching || state.codingDispatching || !!localRun || tooLong || (!hasPrompt && !setupLocal);
  $("prompt").placeholder = onDevice ? "Message locally…" : "Message Hive…";
  $("send").textContent = setupLocal ? "Set up" : local ? "Local" : ride ? "Plan ride" : code ? "Review task" : "Send";
  if (setupLocal) $("send").title = hasPrompt ? "Set up Hive Local" : "Set up Writing for local chat";
  else $("send").removeAttribute("title");
  $("stop-response").hidden = !state.stream && !localRun;
  $("repository-control").hidden = false;
  $("repository").disabled = !!state.conversation?.repository || state.dispatching || state.codingDispatching;
  for (const control of all(".environment-use, #use-environment")) control.disabled = state.dispatching || state.codingDispatching;
  const repository = currentRepository();
  const automatic = reviewRepository();
  const defaultRepository = $("repository").options[0];
  if (defaultRepository?.value === "") defaultRepository.textContent = automatic ? "Automatic · " + automatic : "Select repository";
  $("fitness-control").hidden = intent.mode !== "fitness";
  const useContext = $("conversation-context-consent").checked;
  $("composer-options").disabled = !!localRun;
  $("composer-options").dataset.open = onDevice ? "local" : "task-options";
  $("composer-context-label").textContent = onDevice ? "Tools" : useContext ? "Context" : "Context off";
  $("composer-options").setAttribute("aria-label", onDevice ? "Hive Local tools" : useContext ? "Conversation context" : "Conversation context, reuse off");
  $("start-coding").hidden = !code;
  $("code-review-prompt").hidden = !code;
  $("code-review-prompt").textContent = code ? $("prompt").value.trim() : "";
  $("answer-in-chat").hidden = !code;
  $("answer-in-chat").disabled = $("send").disabled;
  $("local-dictate").hidden = !onDevice || !localEnabled || !!localRun || !!state.stream || hasPrompt ||
    !("processLocally" in ((window.SpeechRecognition||window.webkitSpeechRecognition)?.prototype || {}));
  $("background-answer").hidden = local || ride || code || !hasPrompt || wantsWeatherLocation() || state.health?.runs?.backgroundAvailable !== true || state.workspaceContext.some(source => source.kind === "mail");
  $("background-answer").disabled = $("send").disabled || state.contextPending;
  $("parallel-research").hidden = !intent.needsResearch || !hasPrompt || state.health?.runs?.parallelAvailable !== true || $("background-answer").hidden;
  $("parallel-research").disabled = $("background-answer").disabled;
  $("repository-note").hidden = !!repository || !($("prompt").value.trim() && intent.mode === "developer");
  const continuation = state.codingRuns.find(run => run.id === state.codingContinuation && run.canContinue);
  if (!continuation) state.codingContinuation = null;
  const restart = state.codingRuns.find(run => run.id === state.codingRestart?.id && !codingActive(run));
  if (!restart) state.codingRestart = null;
  const recovery = continuation || restart;
  const activeTask = state.codingRuns.some(run => codingActive(run) && run.id !== continuation?.id);
  $("start-coding").textContent = continuation ? "Continue task" : state.codingRestart?.checkId ? "Work on follow-up" : state.codingRestart?.restoreRevision ? "Restore and continue" : restart ? "Start again" : "Work on task";
  $("start-coding").disabled = !ready || state.health?.coding?.ready !== true || state.health?.coding?.storageReady !== true || !repository || !!state.stream || state.dispatching || state.codingDispatching || state.codingLoading || !!state.codingLoadError || activeTask || !hasPrompt;
  $("coding-environment").disabled = !!recovery || activeTask || state.environmentsLoading || state.codingDispatching;
  $("coding-environment").title = recovery ? "This task keeps its original cloud environment." : "Choose reusable cloud setup for the next task.";
  $("coding-options").hidden = false;
  $("coding-health").textContent = state.health?.coding?.ready ? "" : state.health?.coding?.message || "Coding tasks are unavailable. You can still ask Hive about this repository with Send.";
  $("coding-health").hidden = !code || !$("coding-health").textContent;
  $("coding-continue-note").hidden = !code || !recovery;
  $("coding-continue-label").textContent = continuation ? "Continuing this cloud workspace" : state.codingRestart?.checkId ? "Following up on a failed GitHub check" : state.codingRestart?.restoreRevision ? `Restoring saved revision ${state.codingRestart.restoreRevision} at its original commit` : restart ? "Fresh workspace · original environment settings" : "";
  const publish = $("publish-coding"), review = state.codingReview;
  if (publish && review?.run) publish.disabled = publish.classList.contains("busy-label") || review.stale || !review.hasFiles || !codingCanPublish(review.run) || !state.health?.github?.connected;
  $("attach-context").disabled = !repository || !state.health?.storage?.ready;
  if (state.contextPending) { $("send").disabled = true; $("start-coding").disabled = true; }
  if (fw) updateNativeHeader();
  const needsProvider = state.privateReady && state.health?.storage?.ready && (!state.health.provider?.keySaved || state.health.provider?.decryptable === false);
  // Stop, provider setup and send share the same slot in the composer.
  const connect = $("connect-provider");
  const reconnect = state.health?.provider?.keySaved;
  connect.hidden = local || !needsProvider || ride || !$("stop-response").hidden;
  connect.textContent = reconnect ? "Reconnect" : "Connect";
  connect.title = reconnect ? "Reconnect provider" : "Connect provider";
  connect.setAttribute("aria-label", connect.title);
  $("send").hidden = !$("stop-response").hidden || !connect.hidden;
  $("composer-hint").textContent = recoveryHint && hasPrompt && onDevice && !setupLocal ? recoveryHint :
    tooLong ? "Local supports up to 1,200 characters." :
    request?.action ? (setupLocal ? (readsRecords(request) ? "Enable InFlite data in Hive Local." : "Turn on on-device tools in Hive Local.") :
      request.kind==="person" ? targetNames(request)+" · Search by name" :
      request.action==="evidence" || request.apps?.length && request.apps.every(app=>request.reuse?.[app]) ? "This conversation only" :
      request.reuse ? targetNames({apps:request.apps.filter(app=>!request.reuse[app])})+" · Online check" :
      request.action==="workspace" && readsRecords(request) ? targetNames(request)+" · Online check" :
      request.action==="workspace" ? "Encrypted on save" :
      request.action==="related" ? targetNames(request)+" · Recent titles, local search" :
      ["ridePlan","performance","allocation","commitments","overview"].includes(request.action) ? targetNames(request)+" · Online check" :
      request.action==="assistant" ? (readsRecords(request)?"Online check · Local review":"Review before saving") :
      readsRecords(request) ? "Search " + targetNames(request) + " · Only the search terms are shared" :
      isDraft(request) ? "Review in " + localAppNames[request.app] : "") :
    request?.app ? (setupLocal ? "Enable InFlite data in Hive Local." : lookupHint(request)) :
    request?.instant ? (setupLocal ? "Turn on on-device tools in Hive Local." : "On this device") :
    setupLocal ? (hasPrompt ? "Install Writing to chat locally." : "") :
    onDevice ? (state.context.length || state.workspaceContext.length ? "Local ignores attachments. Use Web to include them." : "") :
    local ? (request?.previous ? "On this device · Last Hive answer" : "On this device · Only the text above") :
    localTurns.length && hasPrompt ? "Web won’t receive local messages." : !state.health?.storage?.ready ? "Prepare the workspace to start a conversation." : state.conversation?.archived ? "Restore this conversation to continue." : state.stream && state.stream.conversationId !== state.activeId ? "A response is running in another conversation." : intent.needsFitnessData && !$("fitness-consent").checked ? "Use Context to include your Fitness summary." : "";
  $("composer-hint").hidden = !$("composer-hint").textContent;
}
function saveDraft() { state.drafts.set(state.activeId || "new", { prompt: $("prompt").value, context: [...state.context], fitness: $("fitness-consent").checked, allowConversationContext: $("conversation-context-consent").checked, environmentId: state.environmentId, repository: $("repository").value }); }
function restoreDraft(id) { const draft = state.drafts.get(id || "new"); $("prompt").value = draft?.prompt || ""; state.context = draft?.context || []; state.environmentId = draft?.environmentId || ""; setRepository(state.conversation?.repository || draft?.repository || ""); $("fitness-consent").checked = !!draft?.fitness; $("conversation-context-consent").checked = draft?.allowConversationContext !== false; renderContextChips(); fillEnvironmentChoices(); resizePrompt(); }
function renderThreads() {
  const list = $("conversation-list"), archived = $("show-archived").checked;
  const query = $("conversation-search").value.trim().toLowerCase();
  const filter = archived + ":" + query;
  if (filter !== threadFilter) { threadFilter = filter; threadListLimit = 50; }
  const words = query.split(/\s+/).filter(Boolean);
  const searchResult=query && threadSearch?.query===query && threadSearch.archived===archived ? threadSearch : null;
  const entries=searchResult ? searchResult.rows : threadsArchived===archived ? state.conversations : [];
  const cursor=searchResult ? searchResult.cursor : !query && threadsArchived===archived ? threadCursor : null;
  const rows = entries.filter(c => {
    const searchable = [c.title, c.repository, modeNames[c.mode] || c.mode].join(" ").toLowerCase();
    return words.every(word => searchable.includes(word));
  });
  const content = [];
  for (const c of rows.slice(0,threadListLimit)) {
    const b = button("", () => selectConversation(c.id), "ifl-row hive-disclosure");
    b.setAttribute("aria-current", String(c.id === state.activeId));
    const text = node("span", "ifl-tx");
    b.title = c.title || "Untitled conversation";
    text.append(node("b", "thread-name", b.title), node("small", "thread-date", [c.repository, shortDate(c.updated_at || c.created_at)].filter(Boolean).join(" · ")));
    b.append(text);
    content.push(b);
  }
  if (rows.length > threadListLimit || cursor) content.push(button("Show more conversations", async () => {
    const previousLimit=threadListLimit;
    if (rows.length<=threadListLimit && cursor) {
      if (threadsRequest) return;
      await loadThreads({more:true,search:!!query});
      if (threadsError || filter!==threadFilter) return;
    }
    threadListLimit+=50; renderThreads();
    list.children[previousLimit]?.focus();
  }, "quiet-button"));
  if (!rows.length && !threadsError) content.push(emptyState(threadsRequest ? "Loading conversations…" :
    words.length ? "No matching conversations" : archived ? "No archived conversations" : "No conversations yet"));
  $("clear-conversation-search").hidden = !$("conversation-search").value;
  if (threadsError) {
    content.push(emptyState("History is unavailable", threadsError, button("Retry history", loadThreads, "quiet-button")));
  }
  list.setAttribute("aria-busy", String(!!threadsRequest)); list.replaceChildren(...content);
}
async function loadThreads({more=false,search=false}={}) {
  clearTimeout(threadSearchTimer);
  threadsRequest?.abort();
  const request = new AbortController(), archived = $("show-archived").checked;
  const query=search ? $("conversation-search").value.trim().toLowerCase() : "";
  loadingBaseHistory=!more&&!search;
  if(loadingBaseHistory)threadSearch=null;
  const cursor=more ? (query ? threadSearch?.cursor : threadCursor) : null;
  threadsRequest = request; threadsError = ""; renderThreads();
  try {
    const params=new URLSearchParams({archived:archived?"1":"0",view:"index"});
    if(cursor)params.set("before",cursor);
    const options={signal:request.signal,timeout:20000};
    const result=query
      ? await api("conversations/search","POST",{archived,query,before:cursor},options)
      : await api("conversations?"+params,"GET",undefined,options);
    if (threadsRequest!==request || disposed) return;
    const prior=cursor ? (query ? threadSearch.rows : state.conversations) : [];
    const entries=new Map(prior.map(c=>[c.id,c]));
    for(const c of result.conversations || []) entries.set(c.id,c);
    const rows=[...entries.values()];
    if(query)threadSearch={query,archived,rows,cursor:result.nextCursor};
    else {
      state.conversations=rows; threadsArchived=archived; threadCursor=result.nextCursor;
      fw?.workspace?.changed();
    }
  } catch (error) {
    if (threadsRequest === request && !error.accountChanged) threadsError = "Conversation history could not load. " + errorText(error);
  } finally {
    if (threadsRequest === request) { threadsRequest = null; loadingBaseHistory=false; renderThreads(); }
  }
  if (!disposed&&!request.signal.aborted&&!threadsError&&!more&&!search&&threadCursor&&!composingHistory&&$("conversation-search").value.trim()) await loadThreads({search:true});
}
function filterThreads(event) {
  clearTimeout(threadSearchTimer);
  if (!loadingBaseHistory) { threadsRequest?.abort(); threadsRequest=null; }
  threadSearch=null; threadsError="";
  if (event?.type==="compositionstart") composingHistory=true;
  if (event?.type==="compositionend") composingHistory=false;
  if (event?.isComposing || composingHistory) return;
  const query=$("conversation-search").value.trim();
  // The first page is a complete local index for small histories.
  if (!loadingBaseHistory && (threadsArchived!==$("show-archived").checked || (query && threadCursor))) {
    threadSearchTimer=setTimeout(()=>loadThreads({search:!!query}),150);
  }
  renderThreads();
}
function cancelThreadSelection() {
  const request = threadSelection; threadSelection = null; request?.abort();
  $("messages").removeAttribute("aria-busy");
}
function pauseThreadUpdates() {
  if (!threadView) return;
  clearTimeout(threadView.timer);
  threadView.request?.abort();
  threadView.request = null;
}
function clearThreadView() { pauseThreadUpdates(); threadView = null; }
function threadPath(id) { return "conversations/" + encodeURIComponent(id) + "/thread"; }
function createThreadView(id, cursor = null) {
  return { id, cursor, background: new Map(), receipts: new Map(), request: null, timer: null, failures: 0 };
}
function receiptLink(path, label, app) {
  if (typeof path !== "string") return null;
  if (app === "fitness" ? path !== "/fitness/#routes" : !/^\/calendar\/#item=[A-Za-z0-9%._~-]+$/.test(path)) return null;
  const link = node("a", "text-button", label);
  link.href = path;
  if (fw) link.addEventListener("click", event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    fw.nav.go(path);
  });
  return link;
}
function rideReceiptWindow(receipt) {
  try {
    const start = new Date(receipt.start), end = new Date(receipt.end), timeZone = receipt.timezone;
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return "";
    const date = start.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", timeZone });
    const options = { hour: "numeric", minute: "2-digit", timeZone };
    return date + " · " + start.toLocaleTimeString([], options) + "–" + end.toLocaleTimeString([], { ...options, timeZoneName: "short" });
  } catch { return ""; }
}
function renderThreadExtras() {
  const previous = $("thread-runs"), messages = $("messages");
  const runs = threadView ? [...threadView.background.values()] : [];
  const receipts = threadView ? [...threadView.receipts] : [];
  if (!runs.length && !receipts.length) { previous?.remove(); updateLatestControl(); return; }
  messages.querySelector(".welcome, .empty-conversation")?.remove();
  const nearBottom = isAtLatest(messages);
  const old = new Map([...previous?.children || []].map(card => [card.dataset.threadKey, card]));
  const focusedId = previous?.contains(document.activeElement) && document.activeElement.dataset.runId;
  const list = node("section", "thread-runs");
  list.id = "thread-runs"; list.setAttribute("aria-label", "Conversation activity");
  for (const run of runs) {
    const key = run.kind + ":" + run.id;
    const stamp = JSON.stringify([run.status, run.checkpoint, run.revision, run.title]);
    const existing = old.get(key);
    if (existing?.dataset.snapshot === stamp) { list.append(existing); continue; }
    const card = button("", event => openRecentRun(run, event.currentTarget), "thread-run-card quiet-button");
    card.dataset.runId = run.id; card.dataset.threadKey = key; card.dataset.snapshot = stamp;
    const label = node("span", "ifl-tx");
    label.append(node("b", "", run.title || "Background run"), node("small", "", runStatus(run)));
    card.append(label, node("span", "thread-run-chevron")); list.append(card);
  }
  for (const [id, receipt] of receipts) {
    const key = "ride_receipt:" + id;
    const stamp = JSON.stringify(receipt);
    const existing = old.get(key);
    if (existing?.dataset.snapshot === stamp) { list.append(existing); continue; }
    const card = node("article", "ride-thread-receipt");
    card.dataset.threadKey = key; card.dataset.snapshot = stamp;
    const label = node("span", "ride-receipt-label"), icon = node("img");
    icon.src = "/apps/fitness.svg"; icon.alt = ""; icon.width = 25; icon.height = 25;
    label.append(icon, node("h3", "", "Ride saved"));
    card.append(label, node("p", "", receipt.routeName || "Your ride"));
    const window = rideReceiptWindow(receipt);
    if (window) card.append(node("p", "muted", window));
    const links = [receiptLink(receipt.fitnessUrl, "Open in Fitness", "fitness"), receiptLink(receipt.calendarUrl, "Open Calendar event", "calendar")].filter(Boolean);
    if (links.length) { const actions = node("div", "ride-receipt-links"); actions.append(...links); card.append(actions); }
    list.append(card);
  }
  if (previous) previous.replaceWith(list); else messages.insertBefore(list, $("coding-runs"));
  if (focusedId) list.querySelector('[data-run-id="' + CSS.escape(focusedId) + '"]')?.focus({ preventScroll: true });
  if (nearBottom) jumpToLatest(); else updateLatestControl();
}
function applyThreadChanges(view, changes) {
  let refreshBackground = false, refreshCoding = false;
  for (const change of changes) {
    const { kind, id, operation, entry } = change;
    if (kind === "background" || kind === "scheduled") {
      const key = kind + ":" + id;
      if (operation === "remove") refreshBackground = view.background.delete(key) || refreshBackground;
      else if (entry?.run) {
        const old = view.background.get(key);
        if (!old || (entry.run.revision || 0) >= (old.revision || 0)) { view.background.set(key, entry.run); refreshBackground = true; }
      }
    } else if (kind === "ride_receipt") {
      if (operation === "remove") refreshBackground = view.receipts.delete(id) || refreshBackground;
      else if (entry?.receipt) { view.receipts.set(id, entry.receipt); refreshBackground = true; }
    } else if (kind === "answer") {
      if (state.stream?.conversationId === view.id && state.stream.message.id === id) continue;
      const old = state.messages.find(message => message.id === id);
      if (operation === "remove" && old) {
        state.messages = state.messages.filter(message => message.id !== id);
        $("messages").querySelector('[data-message-id="' + CSS.escape(id) + '"]')?.remove();
        updateLatestControl();
      } else if (entry?.message && (!old || Number(entry.message.updated_at) >= (Number(old.updated_at) || 0))) {
        updateMessage(entry.message, view.id);
      }
    } else if (kind === "coding") {
      const old = state.codingRuns.find(run => run.id === id);
      if (operation === "remove" && old) { state.codingRuns = state.codingRuns.filter(run => run !== old); refreshCoding = true; }
      else if (!old && entry?.run?.conversationId === view.id) { state.codingRuns.push(entry.run); refreshCoding = true; }
    }
  }
  if (refreshBackground) renderThreadExtras();
  if (refreshCoding) { renderCodingRuns(); updateComposer(); void observeCodingRuns({ restore: false }); }
}
async function refreshThreadView() {
  const view = threadView;
  if (!view || view.id !== state.activeId || threadSelection || !state.privateReady || !visible() || view.request) return;
  clearTimeout(view.timer);
  const request = new AbortController();
  view.request = request;
  let hasMore = false, stopped = false;
  try {
    const result = await api(threadPath(view.id) + (view.cursor ? "?after=" + encodeURIComponent(view.cursor) : ""), "GET", undefined, { signal: request.signal, timeout: 20000 });
    if (view !== threadView || view.request !== request || !visible()) return;
    if (result.version !== 1 || typeof result.cursor !== "string") return;
    const changes = result.changes || (result.entries || []).map(entry => ({ kind: entry.kind, id: entry.id, entry }));
    applyThreadChanges(view, changes);
    view.cursor = result.cursor; hasMore = result.hasMore === true; view.failures = 0;
  } catch (error) {
    if (error.accountChanged || request.signal.aborted) return;
    stopped = error.status === 404;
    if (error.code === "invalid_cursor") view.cursor = null;
    view.failures++;
  } finally {
    if (view.request === request) view.request = null;
    if (!stopped && !request.signal.aborted && view === threadView && visible() &&
        (hasMore || [...view.background.values()].some(run => run.active === true || ["queued", "running", "stopping"].includes(run.status)))) {
      view.timer = setTimeout(refreshThreadView, hasMore ? 0 : Math.min(30000, 5000 * 2 ** view.failures));
    }
  }
}
function replaceConversationUrl(id) { if (fw) { if (!routing && !routeSyncSuppressed && shown) fw.nav.go(fw.nav.href("conversations", id || null), { replace: true }); return; } const url = new URL(location.href); if (id) url.searchParams.set("conversation", id); else url.searchParams.delete("conversation"); history.replaceState(null, "", url.pathname + url.search); }
async function selectConversation(id, { preserveDraft = false, pendingResult } = {}) {
  cancelThreadSelection();
  const request = new AbortController(), generation = ++state.navigation;
  threadSelection = request; detachCodingObserver(); pauseThreadUpdates(); navigation(false);
  $("messages").setAttribute("aria-busy", "true"); $("conversation-status").textContent = "Loading conversation…"; updateComposer();
  try {
    const options = { signal: request.signal, timeout: 20000 };
    let snapshot;
    if (state.health?.thread?.ready) {
      try {
        const data = await api(threadPath(id), "GET", undefined, options);
        if (data.version === 1 && Array.isArray(data.entries) && typeof data.cursor === "string") snapshot = data;
      } catch (error) {
        if (error.status !== 404 && error.status !== 503 && error.code !== "thread_storage_upgrade_required") throw error;
      }
    }
    const result = snapshot ? {
      conversation: snapshot.conversation,
      messages: snapshot.entries.flatMap(entry => entry.kind === "answer" && entry.message ? [entry.message] : []),
      hasMore: snapshot.hasEarlier, nextBeforeId: snapshot.nextBeforeId,
    } : await api("conversations/" + encodeURIComponent(id), "GET", undefined, options);
    if (threadSelection !== request || generation !== state.navigation) return;
    if (!preserveDraft) saveDraft();
    threadSelection = null; $("messages").removeAttribute("aria-busy"); feedback("coding-feedback", "");
    clearThreadView();
    state.codingRuns = []; state.codingContinuation = null; state.codingRestart = null; state.codingLoadError = "";
    if (snapshot) {
      threadView = createThreadView(id, snapshot.cursor);
      for (const entry of snapshot.entries) {
        if (entry.kind === "coding" && entry.run?.conversationId === id) state.codingRuns.push(entry.run);
        if ((entry.kind === "background" || entry.kind === "scheduled") && entry.run) threadView.background.set(entry.kind + ":" + entry.id, entry.run);
        if (entry.kind === "ride_receipt" && entry.receipt) threadView.receipts.set(entry.id, entry.receipt);
      }
    }
    if (state.activeId !== id) clearLocalTurns(id);
    state.conversation = result.conversation; state.activeId = id; state.messages = result.messages || [];
    if (pendingResult) {
      const index = state.messages.findIndex(message => message.id === pendingResult.id);
      const saved = state.messages[index];
      if (!saved) state.messages.push(pendingResult);
      else if (saved.status === "running") state.messages[index] = {
        ...saved, status: "uncertain", errorMessage: pendingResult.errorMessage,
        answer: (saved.answer || "").length > pendingResult.answer.length ? saved.answer : pendingResult.answer,
      };
    }
    if (state.stream?.conversationId === id) { const at = state.messages.findIndex(m => m.id === state.stream.message.id); if (at < 0) state.messages.push(state.stream.message); else state.messages[at] = state.stream.message; }
    setRepository(state.conversation.repository || "");
    setConversationTitle(state.conversation.title || "Untitled conversation"); $("conversation-menu").hidden = false; $("conversation-menu").open = false;
    $("archive-conversation").textContent = state.conversation.archived ? "Restore conversation" : "Archive";
    $("thread-summary").hidden = !state.conversation.summary; $("thread-summary-text").textContent = state.conversation.summary || "";
    state.messagePage = { hasMore: !!result.hasMore, nextBeforeId: result.nextBeforeId }; $("older-history").hidden = !state.messagePage.hasMore;
    state.workspaceContext = []; restoreDraft(id); recoverLocal(); renderMessages(); renderThreads(); updateComposer(); replaceConversationUrl(id); $("conversation-status").textContent = "";
    if (threadView && [...threadView.background.values()].some(run => run.active)) void refreshThreadView();
    await Promise.allSettled([observeCodingRuns({ restore: !snapshot }), loadWorkspaceContext(id, generation)]);
  } catch (error) { if (threadSelection === request && generation === state.navigation && !error.accountChanged) {
    threadSelection = null; $("messages").removeAttribute("aria-busy");
    $("conversation-status").replaceChildren(node("span", "", errorText(error)));
    if (error.status === 404 && !state.activeId) {
      setConversationTitle("Conversation unavailable"); renderMessages();
      $("conversation-status").append(button("Start a new conversation", () => newConversation(), "text-button"));
    } else if (error.status !== 404) $("conversation-status").append(button("Retry opening", () => selectConversation(id, { preserveDraft }), "text-button"));
    updateComposer();
    if (state.activeId) { void refreshThreadView(); await observeCodingRuns({ restore: false }); }
  } }
}
function newConversation() {
  if (localDraft && !state.activeId) $("prompt").value = "";
  clearLocalTurns(); sheets.closeAll(); cancelThreadSelection(); clearThreadView(); $("conversation-status").replaceChildren(); feedback("coding-feedback", ""); saveDraft(); detachCodingObserver(); state.codingRuns = []; state.codingContinuation = null; state.codingRestart = null; state.codingLoadError = ""; state.codingLoading = false; state.navigation++; state.activeId = null; state.conversation = null; state.messages = []; state.messagePage = {}; state.context = []; state.workspaceContext = []; setConversationTitle("New conversation"); $("conversation-menu").hidden = true; $("thread-summary").hidden = true; $("older-history").hidden = true; restoreDraft(null); renderMessages(); renderThreads(); updateComposer(); replaceConversationUrl(null); navigation(false); $("prompt").focus(); }
async function loadOlderMessages(control) {
  await busy(control, async () => {
    const id = state.activeId, generation = state.navigation, before = state.messagePage.nextBeforeId;
    if (!id || threadSelection || !state.messagePage.hasMore || !before) return;
    const result = await api("conversations/" + encodeURIComponent(id) + "?before=" + encodeURIComponent(before) + "&limit=100");
    if (id !== state.activeId || generation !== state.navigation) return;
    const container = $("messages"), anchor = container.querySelector(".turn"), top = anchor?.getBoundingClientRect().top;
    const known = new Set(state.messages.map(message => message.id));
    const older = (result.messages || []).filter(message => !known.has(message.id));
    state.messages = [...older, ...state.messages];
    state.messagePage = { hasMore: !!result.hasMore, nextBeforeId: result.nextBeforeId };
    container.prepend(...older.map(messageElement));
    $("older-history").hidden = !state.messagePage.hasMore;
    if (anchor) container.scrollTop += anchor.getBoundingClientRect().top - top;
    if (document.activeElement === control && control.parentElement.hidden) container.focus({ preventScroll: true });
    updateLatestControl();
  });
}
async function ensureConversation(snapshot = {}, lease = {}) {
  const current = () => !lease.signal?.aborted && (!lease.current || lease.current());
  if (!current()) throw new DOMException("Action ended", "AbortError");
  if (state.activeId) return state.conversation;
  const generation = state.navigation, mode = snapshot.mode || "personal", repository = snapshot.repository ?? $("repository").value;
  const result = await api("conversations", "POST", { title: (snapshot.prompt ?? $("prompt").value).trim().slice(0, 80) || "New conversation", mode, repository: mode === "developer" ? repository || null : null }, { signal: lease.signal });
  if (!current()) throw new DOMException("Action ended", "AbortError");
  if (generation === state.navigation && !state.activeId) { state.conversation = result.conversation; state.activeId = result.conversation.id; setConversationTitle(result.conversation.title); $("conversation-menu").hidden = false; replaceConversationUrl(state.activeId); updateComposer(); }
  loadThreads().catch(() => {}); return result.conversation;
}
function sourceList(sources = []) { const list = node("ol", "source-list"); const seen = new Set(); sources.forEach((source, i) => { const url = safeUrl(source.url); if (!url || seen.has(url)) return; seen.add(url); const li = node("li"), a = node("a", "", (i + 1) + ". " + (source.title || new URL(url).hostname)); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = source.title || url; li.append(a); list.append(li); }); return list; }
function isAtLatest(container, tolerance = 100) {
  return container.scrollHeight - container.scrollTop - container.clientHeight < tolerance;
}
function updateLatestControl() {
  const control = $("jump-to-latest");
  const hidden = !(localTurns.length || state.messages.length || state.codingRuns.length || threadView?.background.size || threadView?.receipts.size) || isAtLatest($("messages"));
  if (control.hidden !== hidden) control.hidden = hidden;
}
function jumpToLatest({ focus = false } = {}) {
  const container = $("messages");
  if (focus) container.focus({ preventScroll: true });
  container.scrollTop = container.scrollHeight;
  updateLatestControl();
}
function renderMessages() {
  const container = $("messages"); container.replaceChildren();
  if (!localTurns.length && !state.messages.length && !state.codingRuns.length && !state.codingLoadError && !threadView?.background.size && !threadView?.receipts.size) {
    if (fw && state.activeId) {
      const empty = emptyState("No messages yet");
      empty.classList.add("empty-conversation");
      container.append(empty);
      updateLatestControl();
      return;
    }
    const welcome = $("welcome-template").content.cloneNode(true);
    const suggestions = welcome.querySelector(".suggestions-toggle");
    suggestions.addEventListener("click", () => expandSuggestions($("hive-more").hidden));
    welcome.querySelector(".welcome").addEventListener("keydown", event => {
      if (event.key !== "Escape" || $("hive-more").hidden) return;
      event.stopPropagation();
      expandSuggestions(false);
      suggestions.focus();
    });
    const recent = welcome.querySelector('[data-open="runs"]');
    recent?.addEventListener("click", () => showPanel("runs", recent));
    for (const starter of welcome.querySelectorAll("[data-starter], [data-prompt]")) starter.addEventListener("click", () => {
      const prompt = $("prompt");
      expandSuggestions(false);
      if (prompt.value.trim()) toast("Clear your draft to use a suggestion.");
      else {
        prompt.value = starter.dataset.starter || starter.dataset.prompt;
        prompt.dispatchEvent(new Event("input", { bubbles: true }));
      }
      prompt.focus();
    });
    container.append(welcome); showChatMode(); syncHistory();
    updateLatestControl();
    return;
  }
  const webIds = new Set(state.messages.map(message => message.id));
  const byAnchor = new Map();
  for (const turn of localTurns) {
    if (!webIds.has(turn.afterId)) container.append(localMessageElement(turn));
    else {
      if (!byAnchor.has(turn.afterId)) byAnchor.set(turn.afterId, []);
      byAnchor.get(turn.afterId).push(turn);
    }
  }
  for (const message of state.messages) {
    container.append(messageElement(message));
    for (const turn of byAnchor.get(message.id) || []) container.append(localMessageElement(turn));
  }
  renderThreadExtras();
  renderCodingRuns();
  jumpToLatest();
}
function messageContext(message, running) {
  const recorded = message.context || [];
  const repository = !running && message.repository;
  const links = new Map();
  const attached = [];
  for (const item of recorded) {
    if (item.kind === "conversation_context") {
      const path = conversationContextPath(item, location.origin);
      if (path && !links.has(path)) links.set(path, item);
    } else attached.push(item);
  }
  if (!links.size && !attached.length && !repository) return null;
  const group = node("div", "answer-context");
  if (links.size) {
    const details = node("details", "answer-context-disclosure");
    details.append(node("summary", "", "Context used"));
    const list = node("ul", "answer-context-links");
    for (const [path, item] of links) {
      const row = node("li"), link = node("a", "", item.title || "Earlier conversation");
      link.href = path;
      link.append(node("small", "", contextDomains[item.domain]));
      if (fw) link.addEventListener("click", event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        fw.nav.go(fw.nav.href("conversations", item.conversationId));
      });
      row.append(link); list.append(row);
    }
    details.append(list); group.append(details);
  }
  if (attached.length || repository) {
    const chips = node("div", "context-note context-chips");
    chips.setAttribute("aria-label", "Context used for this response");
    if (repository) chips.append(node("span", "context-chip", "Repository · " + repository));
    const appNames = { notes: "Notes", mail: "Mail", hive: "Hive" };
    for (const item of attached) {
      const app = item.kind === "app_source" && appNames[item.app];
      const title = (app ? app + " · " : "") + (item.path || item.title || item.repository || item.kind);
      chips.append(node("span", "context-chip", title + (item.ref ? " · " + String(item.ref).slice(0, 12) : "") +
        ((item.kind === "mail" || app) && item.truncated ? " · Partial context" : "")));
    }
    group.append(chips);
  }
  return group;
}
function messageElement(message) {
  const group = node("section", "turn"); group.dataset.messageId = message.id;
  const user = node("article", "message user"), userBody = node("div", "message-content", message.prompt); user.append(userBody); group.append(user);
  const assistant = node("article", "message assistant"), heading = node("div", "message-heading");
  heading.append(assistantLabel());
  const status = node("span", "message-status", message.status === "running" ? "Responding…" : message.status === "completed" ? "" : message.status || ""); status.dataset.status = message.status; status.hidden = message.status === "completed"; heading.append(status); assistant.append(heading);
  const running = message.status === "running";
  const body = node("div", running ? "message-content streaming-text" : "message-content");
  if (running) body.append(document.createTextNode(message.answer || ""));
  else renderAnswer(body, message.answer || "", message.sources || []);
  assistant.append(body);
  if (!running) assistant.append(sourceList(message.sources));
  if (message.error_code || message.errorMessage) assistant.append(node("p", "message-error", message.errorMessage || "This response is " + (message.status || "unavailable") + ". " + String(message.error_code || "").replaceAll("_", " ")));
  const used = messageContext(message, running);
  if (used) assistant.append(used);
  const actions = node("div", "message-actions");
  if (!running && message.answer) actions.append(copyAnswer(message.answer));
  if (message.answer && message.status !== "running") actions.append(button("Save as brief", e => busy(e.currentTarget, async () => { const result = await api("briefs", "POST", { conversationId: state.activeId, messageId: message.id, title: state.conversation?.title }); toast("Saved to research briefs."); return result; })));
  if (message.answer && message.status !== "running" && fw?.workspace?.handoffs) {
    const context = (message.context || []).find(item => item.kind === "mail");
    const source = context?.threadId ? { app: "mail", threadId: context.threadId } : undefined;
    const title = (state.conversation?.title || "Hive answer").slice(0, 160);
    const handoff = (app, kind, payload) => async event => busy(event.currentTarget, async () => {
      const result = await fw.workspace.handoffs.send(app, kind, payload);
      if (result?.ok === false || result === false) toast("That app could not open. Your answer is still here.");
    });
    const links = node("div", "message-actions");
    if (context?.threadId && context?.messageId && message.answer.length <= 16000) links.append(button("Review reply in Mail", handoff("mail", "mail-reply", { threadId: context.threadId, messageId: context.messageId, text: message.answer })));
    else if (message.answer.length <= 16000) links.append(button("Draft in Mail", handoff("mail", "text", { subject: title, text: message.answer })));
    if (message.answer.length <= 64000) links.append(button("Save to Notes", handoff("notes", "note-draft", { title, text: message.answer, ...(source ? { source } : {}) })));
    if (message.answer.length <= 4000) links.append(button("Plan in Calendar", handoff("calendar", "event-draft", { title, description: message.answer, ...(source ? { source } : {}) })));
    answerDestinations(actions, links);
  }
  if (["failed", "cancelled", "incomplete"].includes(message.status)) actions.append(button("Retry", () => { if (state.stream) return toast("Stop the current response first."); $("prompt").value = message.prompt; setRepository(state.conversation?.repository || message.repository || ""); state.context = (message.context || []).filter(c => c.automatic !== true && ["file", "pull", "job"].includes(c.kind)).map(contextDescriptor); $("fitness-consent").checked = false; $("conversation-context-consent").checked = message.allowConversationContext === true; renderContextChips(); resizePrompt(); updateComposer(); $("prompt").focus(); toast("Review the prompt, then Send to try again."); }));
  if (message.status === "uncertain") actions.append(button("Check saved result", () => selectConversation(state.activeId, { pendingResult: message })));
  assistant.append(actions); group.append(assistant); return group;
}
function queueMessage(message, conversationId) {
  queuedMessage = { message, conversationId };
  if (!paintFrame) paintFrame = requestAnimationFrame(() => { paintFrame = 0; const next = queuedMessage; queuedMessage = null; if (next && !disposed) updateMessage(next.message, next.conversationId); });
}
function updateMessage(message, conversationId) {
  if (queuedMessage?.message.id === message.id) { cancelAnimationFrame(paintFrame); paintFrame = 0; queuedMessage = null; }
  if (state.activeId !== conversationId) return;
  const index = state.messages.findIndex(m => m.id === message.id); if (index < 0) state.messages.push(message); else state.messages[index] = message;
  const container = $("messages"), nearBottom = isAtLatest(container);
  const old = container.querySelector('[data-message-id="' + CSS.escape(String(message.id)) + '"]');
  const liveText = message.status === "running" && old?.querySelector(".streaming-text")?.firstChild;
  if (liveText) liveText.data = message.answer || "";
  else if (old) old.replaceWith(messageElement(message));
  else { container.querySelector(".welcome, .empty-conversation")?.remove(); container.insertBefore(messageElement(message), $("thread-runs") || $("coding-runs")); }
  if (nearBottom) jumpToLatest();
  else updateLatestControl();
}
function contextDescriptor(c) { const value = { kind: c.kind, repository: c.repository }; for (const k of ["path", "ref", "number", "id"]) if (c[k] != null) value[k] = c[k]; return value; }
function renderContextChips() { const target = $("attached-context"); target.replaceChildren(); state.context.forEach((context, i) => { const chip = node("div", "context-chip"); const title = context.path || context.title || (context.kind === "pull" ? "PR #" + context.number : "Job " + context.id); chip.append(node("span", "", title), button("×", () => { state.context.splice(i, 1); renderContextChips(); updateComposer(); })); chip.lastChild.setAttribute("aria-label", "Remove " + title); chip.title = context.ref ? "Revision " + context.ref : title; target.append(chip); }); renderWorkspaceContext(target); }
function resizePrompt() {
  const el = $("prompt");
  el.style.removeProperty("height");
  el.style.height = Math.min(el.scrollHeight, matchMedia(mobileQuery).matches ? 140 : 180) + "px";
}
async function loadWorkspaceContext(id = state.activeId, generation = state.navigation) {
  if (!id || !fw) return;
  try {
    const data = await api("conversations/" + encodeURIComponent(id) + "/workspace-context");
    if (generation !== state.navigation || state.activeId !== id) return;
    state.workspaceContext = data.context || []; renderContextChips();
  } catch (error) { if (!error.accountChanged && generation === state.navigation) toast("Connected context could not refresh. " + errorText(error)); }
}
function renderWorkspaceContext(target) {
  for (const context of state.workspaceContext) {
    const title = "Mail · " + (context.title || "Selected thread") + (context.truncated ? " · Partial context" : ""), chip = node("div", "context-chip workspace-context-chip");
    chip.append(node("span", "", title), button("×", event => busy(event.currentTarget, async () => {
      const id = state.activeId, generation = state.navigation;
      await api("conversations/" + encodeURIComponent(id) + "/workspace-context", "DELETE");
      if (id === state.activeId && generation === state.navigation) { state.workspaceContext = []; renderContextChips(); }
    })));
    chip.lastChild.setAttribute("aria-label", "Remove " + title); if (context.truncated) chip.title = "Partial context: older messages, long text or attachments may be omitted."; target.append(chip);
  }
  if (state.contextPending) target.append(node("span", "context-chip", "Connecting selected Mail context…"));
}
async function receiveHandoff(token, lease = {}) {
  const ownerEpoch = state.epoch, episode = routeEpoch;
  const current = () => !disposed && shown && ownerEpoch === state.epoch && episode === routeEpoch && !lease.signal?.aborted && (!lease.current || lease.current());
  if (!fw?.workspace?.handoffs || !current()) return { ok: false };
  await ready; if (!current() || !state.privateReady) return { ok: false };
  const handoff = fw.workspace.handoffs.take(token);
  if (!current()) return { ok: false };
  if (handoff?.kind === "race-question") {
    // A fixed, editable question. Fitness data is fetched only on explicit
    // opt-in and submission. Never replace an existing draft or its sources.
    const draft=state.drafts.get("new");
    if (isBusy() || state.context.length || draft?.context?.length) {
      toast("Your draft is still here. Start a new conversation when you’re ready.");
      return {ok:false};
    }
    routeSyncSuppressed++;
    try {
      newConversation();
      $("prompt").value = "Compare my cycling performance and synced time trial predictions. How should I pace my next race?";
      $("fitness-consent").checked = false;
      saveDraft(); resizePrompt(); updateComposer();
      toast("Include your Fitness summary in Context to use synced predictions, then review and send.");
      const generation=state.navigation;
      setTimeout(()=>{
        if(!disposed && shown && ownerEpoch===state.epoch && episode===routeEpoch && generation===state.navigation && !state.activeId)replaceConversationUrl(null);
      },0);
      return {ok:true};
    } finally { routeSyncSuppressed--; }
  }
  if (handoff?.kind !== "mail-context") return { ok: false };
  // Delivery owns the shell's current route until it returns. A nested route
  // change here would invalidate that lease, so synchronize it afterwards.
  routeSyncSuppressed++;
  newConversation();
  const generation = state.navigation;
  state.contextPending = true; renderContextChips(); updateComposer();
  try {
    const conversation = await ensureConversation({ mode: "personal", prompt: handoff.subject || "Mail conversation" }, { ...lease, current });
    if (!current() || generation !== state.navigation) return { ok: false };
    const data = await api("conversations/" + encodeURIComponent(conversation.id) + "/workspace-context", "POST", { source: { app: "mail", kind: "thread", threadId: handoff.threadId, ...(handoff.messageId ? { messageId: handoff.messageId } : {}) } }, { signal: lease.signal });
    if (!current() || generation !== state.navigation || state.activeId !== conversation.id) return { ok: false };
    state.workspaceContext = data.context || [];
    if (!$("prompt").value) $("prompt").value = "Help me with this email thread.";
    saveDraft(); resizePrompt(); toast("Mail context is attached. Ask Hive what you need.");
    setTimeout(() => {
      if (!disposed && shown && ownerEpoch === state.epoch && episode === routeEpoch && generation === state.navigation && state.activeId === conversation.id) replaceConversationUrl(conversation.id);
    }, 0);
    return { ok: true };
  } catch (error) { if (current() && !error.accountChanged) toast("Mail context was not attached. " + errorText(error)); return { ok: false }; }
  finally { routeSyncSuppressed--; if (!disposed && generation === state.navigation) { state.contextPending = false; renderContextChips(); updateComposer(); } }
}
const disconnectedResponse = "The connection ended before Hive could confirm the response. Check the saved result before trying again.";
async function sendMessage(event, { discuss = false } = {}) {
  event?.preventDefault(); if (localRun || state.stream || state.dispatching || weatherLocationRequest) return;
  const local = localRequest();
  if (local !== null) {
    if ($("send").disabled) return;
    if (typeof local === "string") await showPanel("local", $("send"), local);
    else if (needsLocalSetup(local)) await showPanel("local", $("send"), "", null, true);
    else if (local.app || local.text || local.instant) await sendLocal(local);
    return;
  }
  if (!$("prompt").value.trim()) return;
  if (!$("send").disabled && isRideRequest()) { await openRideWatch($("send"), $("prompt").value); return; }
  const control = $("send"); if (control.disabled) return;
  const draft = $("prompt").value, prompt = draft.trim(), intent = turnIntent(prompt);
  if (codeRequested(intent) && !discuss) { feedback("start-coding-feedback", ""); await showPanel("task-options", control); return; }
  const epoch = state.epoch, originId = state.activeId, generation = state.navigation;
  const current = () => visible() && !threadSelection && state.privateReady && epoch === state.epoch &&
    generation === state.navigation && originId === state.activeId && $("prompt").value === draft;
  let weatherLocation;
  if (wantsWeatherLocation(prompt)) {
    weatherLocation = await locateForWeather(current);
    if (weatherLocation === null || !current()) return;
  }
  const previousMessageId = state.messages.at(-1)?.id;
  const options = turnOptions(intent), { mode, repository, context, includeFitness } = options;
  const allowConversationContext = $("conversation-context-consent").checked;
  const detected = repository && resolveRepositoryContext({
    prompt, selectedRepository: repository, repositories: state.repositories, previousMode: "developer",
  });
  const boundRepository = detected?.requested?.length && detected.repository?.toLowerCase() !== repository.toLowerCase()
    ? "" : repository;
  const responseContext = state.workspaceContext.map(context => ({ ...context }));
  state.dispatching = true; $("prompt").value = ""; $("fitness-consent").checked = false; $("conversation-context-consent").checked = true;
  state.drafts.delete(originId || "new"); resizePrompt(); updateComposer();
  let active, restorePrompt = false;
  try {
    const conversation = await ensureConversation({ prompt, mode, repository: boundRepository }), requestId = uuid(), controller = new AbortController(); checkEpoch(epoch);
    active = { epoch, conversationId: conversation.id, requestId, controller, stopped: false, message: { id: requestId, prompt, answer: "", status: "running", sources: [], context: [...context, ...responseContext], includeFitness, allowConversationContext, mode, repository, created_at: Date.now() } };
    state.stream = active; state.dispatching = false; updateMessage(active.message, active.conversationId); updateComposer();
    const turnLocation = weatherLocation && visible() && generation === state.navigation && state.activeId === conversation.id;
    const response = await fetch("/hive/api/chat", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", "X-Inflite": "1", "X-Hive-Owner": state.owner, Accept: "text/event-stream" }, body: JSON.stringify({ conversationId: conversation.id, requestId, prompt, ...options, ...(turnLocation ? { weatherLocation } : {}), ...(allowConversationContext ? {} : { allowConversationContext: false }), ...(previousMessageId ? { previousMessageId } : {}), stream: true }), signal: controller.signal });
    if (!response.ok || !response.headers.get("Content-Type")?.includes("text/event-stream")) {
      let data = {}; try { data = await response.json(); } catch {} checkEpoch(epoch); inspectOwner(response, data);
      const error = Error(data.error || "Hive could not start this response."); error.code = data.code; error.requestId = data.requestId; throw error;
    }
    checkEpoch(epoch); inspectOwner(response, null); let terminal = false;
    for await (const packet of streamEvents(response.body, { signal: controller.signal })) {
      checkEpoch(epoch);
      let data; try { data = JSON.parse(packet.data); } catch { throw Error("Hive returned an unreadable stream event."); }
      if (packet.event === "meta") { if (data.conversationId && data.conversationId !== active.conversationId) throw Error("Hive returned a response for a different conversation."); if (typeof data.messageId === "string" && data.messageId !== active.message.id) { const previous = active.message.id; active.message.id = data.messageId; if (state.activeId === active.conversationId) { const existing = [...$("messages").children].find(el => el.dataset.messageId === previous); if (existing) existing.dataset.messageId = active.message.id; } } }
      else if (packet.event === "status") { if (state.activeId === active.conversationId) $("conversation-status").textContent = ({ connecting: "Connecting…", searching: "Searching sources…", reading_repository: "Reading repository…", responding: "Writing the response…", saving: "Saving the response…" })[data.stage] || "Working…"; }
      else if (packet.event === "delta") { active.message.answer += typeof data.text === "string" ? data.text : ""; queueMessage(active.message, active.conversationId); }
      else if (packet.event === "source") { if (data.source?.url && !active.message.sources.some(s => s.url === data.source.url && s.start_index === data.source.start_index)) active.message.sources.push(data.source); }
      else if (packet.event === "done") { terminal = true; const m = data.message || {}; active.message = { ...active.message, ...m, id: active.message.id, prompt, status: m.status || "completed" }; updateMessage(active.message, active.conversationId); break; }
      else if (packet.event === "error") { terminal = true; restorePrompt = true; active.message.status = active.message.answer ? "incomplete" : "failed"; active.message.error_code = data.code; active.message.errorMessage = (data.error || "The response could not finish.") + (data.requestId ? " Reference: " + data.requestId : ""); updateMessage(active.message, active.conversationId); break; }
    }
    if (!terminal) { active.message.status = "uncertain"; active.message.errorMessage = disconnectedResponse; updateMessage(active.message, active.conversationId); }
  } catch (error) {
    const cancelled = active?.stopped || error.name === "AbortError";
    restorePrompt = !active || !cancelled && !!error.code;
    if (active && state.owner && epoch === state.epoch && !error.accountChanged) {
      active.message.status = cancelled ? "cancelled" : error.code ? "failed" : "uncertain";
      active.message.errorMessage = cancelled ? "Stopped. Any text already received is shown above." : error.code ? errorText(error) : disconnectedResponse;
      updateMessage(active.message, active.conversationId);
    }
    else if (!error.accountChanged && epoch === state.epoch) toast(errorText(error));
  } finally {
    if (epoch === state.epoch) {
      if (restorePrompt) {
        const thread = active?.conversationId || originId;
        if (thread === state.activeId && (thread || generation === state.navigation)) {
          if (!$("prompt").value) { $("prompt").value = draft; $("conversation-context-consent").checked = allowConversationContext; resizePrompt(); }
        } else {
          const saved = state.drafts.get(thread || "new");
          if (saved && !saved.prompt) { saved.prompt = draft; saved.allowConversationContext = allowConversationContext; }
        }
      }
      state.dispatching = false;
      if (state.stream === active) state.stream = null;
      if (active?.conversationId === state.activeId) $("conversation-status").textContent = "";
      updateComposer();
    }
    if (state.privateReady && epoch === state.epoch) { await loadThreads().catch(() => {}); await refreshHealth().catch(() => {}); }
  }
}
async function stopResponse() { if (localRun) { localRun.abort(); return; } const active = state.stream; if (!active) return; active.stopped = true; const cancellation = api("requests/" + encodeURIComponent(active.requestId) + "/cancel", "POST", {}).catch(() => {}); active.controller.abort(); await cancellation; }
async function queueBackgroundAnswer(button, plan) {
  if (button.disabled || button.hidden) return;
  const draft = $("prompt").value, prompt = draft.trim(), generation = state.navigation, epoch = state.epoch;
  const options = turnOptions(turnIntent(prompt)), { mode, repository } = options;
  let draftKey = state.activeId || "new";
  state.dispatching = true; updateComposer();
  try {
    if (plan && !await confirmAction(fw, "Run independent research and verification, then combine the findings? This uses up to three requests from your Hive allowance.")) return;
    checkEpoch(epoch);
    if (generation !== state.navigation) return;
    feedback("coding-feedback", "Saving run…");
    const conversation = await ensureConversation({ prompt, mode, repository });
    checkEpoch(epoch);
    // A first turn starts in the shared new-conversation slot. Once attached,
    // keep even a newer edit or a failed submission with its own conversation.
    if (draftKey === "new" && generation === state.navigation && state.activeId === conversation.id) {
      state.drafts.delete("new");
      draftKey = conversation.id;
      saveDraft();
    }
    const payload = { conversationId: conversation.id, prompt, ...options, ...(plan ? { plan, confirm: true } : {}) };
    const key = JSON.stringify(payload);
    // If the response is lost, retry the same submission instead of creating
    // another run. The server validates that the original payload still matches.
    if (answerSubmission?.key !== key) answerSubmission = { key, id: uuid() };
    const { run } = await api("runs", "POST", { ...payload, requestId: answerSubmission.id }, { timeout: 20000 });
    answerSubmission = null;
    // Consume one-turn permissions with the submitted text, even after navigating away.
    const saved = state.drafts.get(draftKey);
    if (saved?.prompt === draft) state.drafts.set(draftKey, { ...saved, prompt: "", fitness: false, allowConversationContext: true });
    if ((state.activeId || "new") === draftKey && $("prompt").value === draft) {
      $("prompt").value = ""; $("fitness-consent").checked = false; $("conversation-context-consent").checked = true;
      saveDraft(); resizePrompt();
    }
    if (state.activeId === conversation.id && generation === state.navigation) {
      feedback("coding-feedback", "");
      if (state.health?.thread?.ready) {
        threadView ||= createThreadView(conversation.id);
        threadView.background.set("background:" + run.id, run);
        $("messages").querySelector(".welcome, .empty-conversation")?.remove();
        renderThreadExtras();
        void refreshThreadView();
      } else if (visible()) openRunTimeline(run, button);
    } else toast("Hive saved the run. Open Recent runs to follow it.");
  } catch (error) {
    if (!error.accountChanged && epoch === state.epoch) {
      if (error.status && error.status < 500) answerSubmission = null;
      if (generation === state.navigation) feedback("coding-feedback", errorText(error), true);
      else toast(errorText(error));
    }
  } finally {
    if (epoch === state.epoch) { state.dispatching = false; updateComposer(); }
  }
}
async function refreshHealth() { const data = await api("health", "GET", undefined, { timeout: 20000 }); state.health = data; renderHealth(); return data; }
function preferenceValues() {
  const budget=$("daily-budget").value;
  return {memoryEnabled:$("memory-enabled").checked,memory:$("memory-text").value,dailyRequestLimit:Number($("daily-request-limit").value),dailyBudgetUsd:budget===""?null:Number(budget),timezone:$("default-timezone").value.trim()};
}
function applySettings(data) {
  state.settings=data.settings || data;
  for(const [id,key] of Object.entries(preferenceFields)){
    if(changedPreferences.has(key))continue;
    if(key==="memoryEnabled")$(id).checked=!!state.settings[key];
    else $(id).value=state.settings[key]??"";
  }
  if(!changedPreferences.size)dirtyForms.delete("preferences-form");
  if(!dirtyForms.has("schedule-form"))$("schedule-timezone").value=$("default-timezone").value;
}
async function loadSettings() {
  const version=++preferencesVersion;
  const data=await api("settings");
  if(version===preferencesVersion)applySettings(data);
}
async function savePreferences(control,clear=false) {
  const form=$("preferences-form"), other=clear ? form.querySelector('button[type="submit"]') : $("clear-memory");
  return busy(control,async()=>{
    other.disabled=true;
    try {
      if(clear && !await confirmAction(fw,"Clear your saved personal context?"))return;
      const values=preferenceValues();
      const patch=clear ? {memoryEnabled:false,memory:""} : Object.fromEntries([...changedPreferences].map(key=>[key,values[key]]));
      preferencesVersion++;
      const data=Object.keys(patch).length ? await api("settings","PATCH",patch) : await api("settings");
      preferencesVersion++;
      const current=preferenceValues();
      for(const key of Object.keys(patch)){
        if(clear || Object.is(values[key],current[key]))changedPreferences.delete(key);
      }
      applySettings(data);
      feedback("preferences-feedback",clear ? "Saved personal context cleared." : "Preferences saved.");
    } finally { other.disabled=false; }
  },"preferences-feedback");
}
async function loadRepositories() {
  const data = await api("repositories"); state.repositories = data.repositories || [];
  for (const id of ["repository", "schedule-repository", "environment-repository"]) { const el = $(id), selected = el.value; el.replaceChildren(); const none = node("option", "", "Select repository"); none.value = ""; el.append(none); for (const repo of state.repositories) { const option = node("option", "", repo.full_name || repo); option.value = repo.full_name || repo; el.append(option); } if ([...el.options].some(o => o.value === selected)) el.value = selected; }
  if (state.conversation?.repository) setRepository(state.conversation.repository); fillEnvironmentChoices(); updateComposer();
}
function setRepository(value) { const el = $("repository"); if (value && ![...el.options].some(o => o.value === value)) { const option = node("option", "", value); option.value = value; el.append(option); } el.value = value; }
function fillEnvironmentChoices() {
  const select = $("coding-environment"), repository = currentRepository() || $("repository").value;
  const recovery = state.codingRuns.find(run => run.id === (state.codingContinuation || state.codingRestart?.id));
  if (recovery) { const option = node("option", "", (recovery.environment?.name || "Original environment") + " · " + (recovery.environment?.branch || recovery.baseBranch || "default branch")); option.value = "task:" + recovery.id; select.replaceChildren(option); return; }
  select.replaceChildren(); const defaultOption = node("option", "", "Default environment"); defaultOption.value = ""; select.append(defaultOption);
  const compatible = state.environments.filter(environment => environment.repository === repository);
  for (const environment of compatible) { const option = node("option", "", environment.name); option.value = environment.id; select.append(option); }
  if (repository && state.environmentId && !compatible.some(environment => environment.id === state.environmentId)) state.environmentId = "";
  select.value = repository ? state.environmentId : "";
}
async function loadEnvironments() {
  const epoch = state.epoch, generation = ++state.environmentsRequest;
  state.environmentsLoading = true; updateComposer();
  feedback("environments-feedback", state.environmentsReady == null ? "Loading environments…" : "");
  syncEnvironmentLayout();
  try {
    const data = await api("environments"); checkEpoch(epoch); if (generation !== state.environmentsRequest) return;
    state.environments = data.environments || []; state.environmentsReady = data.ready !== false;
    fillEnvironmentChoices(); renderEnvironments(); feedback("environments-feedback", "");
  } catch (error) {
    if (error.accountChanged) throw error;
    if (generation !== state.environmentsRequest) return;
    if (error.code === "environments_storage_upgrade_required") {
      state.environments = []; state.environmentsReady = false; fillEnvironmentChoices(); renderEnvironments();
    } else {
      feedback("environments-feedback", errorText(error), true);
      $("environments-feedback").append(button("Retry environments", loadEnvironments, "quiet-button"));
    }
  } finally {
    if (epoch === state.epoch && generation === state.environmentsRequest) {
      state.environmentsLoading = false;
      syncEnvironmentLayout(); updateComposer();
    }
  }
}
function syncEnvironmentLayout() {
  const empty = !state.environments.length && !state.environmentsLoading && state.environmentsReady === true && !$("environments-feedback").classList.contains("error");
  const editing = !$("environment-form").hidden;
  $("environment-empty").hidden = !empty || editing;
  $("environment-detail").hidden = !empty && !editing;
  $("environment-directory").hidden = empty && !editing;
  $("environments-list").setAttribute("aria-busy", String(state.environmentsLoading));
  $("new-environment").hidden = editing || !state.environmentsReady || empty;
}
function duplicateEnvironment(environment) {
  editEnvironment({ ...environment, id: null, name: environment.name.slice(0, 70) + " copy" });
}
async function archiveEnvironment(environment, control) {
  await busy(control, async () => {
    if (fw && !await confirmAction(fw, "Archive " + environment.name + "? Existing tasks keep their setup.")) return;
    await api("environments/" + encodeURIComponent(environment.id), "DELETE");
    if (state.environmentId === environment.id) state.environmentId = "";
    await loadEnvironments();
    if ($("environment-id").value === environment.id) closeEnvironmentEditor();
    toast("Environment archived. Existing tasks keep their setup.");
  }, "environments-feedback");
}
function renderEnvironments() {
  const list = $("environments-list"); list.replaceChildren();
  const upgrade = state.environmentsReady === false;
  $("environments-upgrade").hidden = !upgrade; $("new-environment").disabled = upgrade; $("create-first-environment").disabled = upgrade;
  for (const environment of state.environments) {
    const card = node("article", "environment-card"); card.dataset.environmentId = environment.id;
    const open = button("", () => editEnvironment(environment), "environment-open ifl-row hive-disclosure"), details = node("span", "ifl-tx");
    details.append(node("b", "", environment.name), node("small", "environment-repository", environment.repository),
      node("small", "environment-config", (environment.branch || "Default branch") + " · " + (environment.machine || "medium")));
    open.append(details);
    open.setAttribute("aria-label", "Edit " + environment.name);
    const actions = node("div", "environment-card-actions"), use = button(fw ? "Use for task" : "Use", () => useEnvironment(environment), "text-button environment-use");
    if (fw) use.setAttribute("aria-label", "Use " + environment.name + " for a task");
    actions.append(use);
    if (!fw) actions.append(button("Duplicate", () => duplicateEnvironment(environment), "text-button"),
      button("Archive", event => archiveEnvironment(environment, event.currentTarget), "text-button danger-text"));
    card.append(open, actions); list.append(card);
  }
  syncEnvironmentLayout();
}
function closeEnvironmentEditor() {
  const id = $("environment-id").value;
  dirtyForms.delete("environment-form"); state.environmentEditorSession++; state.environmentEditorVersion++;
  $("environment-form").hidden = true; $("environment-id").value = ""; state.environmentEditingRevision = null;
  feedback("environment-feedback", ""); syncEnvironmentLayout();
  const opened = $("environments-list").querySelector(`[data-environment-id="${CSS.escape(id)}"] .environment-open`);
  (opened || $("new-environment")).focus();
}
function editEnvironment(environment, { focus = true } = {}) {
  state.environmentEditorSession++; state.environmentEditorVersion++;
  $("environment-empty").hidden = true; $("environment-form").hidden = false;
  $("environment-form-title").textContent = environment?.id ? "Edit environment" : "New environment";
  $("environment-id").value = environment?.id || ""; state.environmentEditingRevision = environment?.id ? environment.revision : null;
  $("environment-name").value = environment?.name || ""; $("environment-branch").value = environment?.branch || ""; $("environment-setup").value = environment?.setupCommand || ""; $("environment-test").value = environment?.testCommand || "";
  const repository = environment?.repository || $("repository").value;
  const select = $("environment-repository"); if (repository && ![...select.options].some(option => option.value === repository)) { const option = node("option", "", repository); option.value = repository; select.append(option); } select.value = repository;
  $("environment-machine").value = environment?.machine || "medium"; $("environment-network").value = environment?.network || "dependencies";
  $("use-environment").hidden = !environment?.id; $("use-environment").disabled = state.dispatching || state.codingDispatching; feedback("environment-feedback", "");
  $("environment-editor-actions").hidden = !fw || !environment?.id;
  syncEnvironmentLayout();
  if (focus) {
    $("environment-form").scrollIntoView({ block: "nearest" });
    $(fw ? "environment-form-title" : "environment-name").focus({ preventScroll: true });
  }
}
function useEnvironment(environment) {
  if (state.dispatching || state.codingDispatching) return;
  if (state.conversation?.repository && state.conversation.repository !== environment.repository) {
    toast("This conversation is connected to " + state.conversation.repository + ". Choose an environment for that repository.");
    return;
  }
  state.codingContinuation = null; state.codingRestart = null;
  if ($("repository").value !== environment.repository) { state.context = []; renderContextChips(); }
  setRepository(environment.repository); state.environmentId = environment.id;
  fillEnvironmentChoices(); updateComposer(); saveDraft();
  const sheet = sheets.top(); if (sheet?.el.id === "environments-dialog") sheet.now();
  if (repositoryReview) void resolveReviewRepository(repositoryReview);
  else $("prompt").focus();
  toast(environment.name + " selected for the next task.");
}
async function saveEnvironment(event) {
  event.preventDefault();
  await busy($("save-environment"), async () => {
    const id = $("environment-id").value, epoch = state.epoch, session = state.environmentEditorSession, version = state.environmentEditorVersion;
    const body = { name: $("environment-name").value.trim(), repository: $("environment-repository").value, branch: $("environment-branch").value.trim(), setupCommand: $("environment-setup").value, testCommand: $("environment-test").value, machine: $("environment-machine").value, network: $("environment-network").value, ...(id && state.environmentEditingRevision != null ? { expectedRevision: state.environmentEditingRevision } : {}) };
    let data;
    try { data = await api("environments" + (id ? "/" + encodeURIComponent(id) : ""), id ? "PATCH" : "POST", body); }
    catch (error) { if (error.accountChanged || session === state.environmentEditorSession) throw error; toast(errorText(error)); return; }
    await loadEnvironments(); checkEpoch(epoch);
    if (session !== state.environmentEditorSession) { toast("Environment saved."); return; }
    if (data.environment && version === state.environmentEditorVersion) {
      dirtyForms.delete("environment-form"); editEnvironment(data.environment, { focus: false });
      feedback("environment-feedback", "Environment saved. New tasks use these settings.");
    } else if (data.environment) {
      $("environment-id").value = data.environment.id; state.environmentEditingRevision = data.environment.revision;
      $("environment-form-title").textContent = "Edit environment"; $("use-environment").hidden = false;
      $("environment-editor-actions").hidden = !fw;
      feedback("environment-feedback", "Environment saved. Your newer edits have not been saved yet.");
    }
  }, "environment-feedback");
}
async function showPanel(name, trigger, request = "", settingsHost = null, downloads = false) {
  if (name === "local") {
    if (!state.privateReady || !state.owner || disposed || sheets.top()?.el.id === "local-dialog") return;
    const owner = state.owner, epoch = state.epoch;
    if (localRun) return;
    chatEngine?.release();
    const local = new AbortController();
    const host = settingsHost || identityHost();
    let leaving = false;
    const sheet = openDialog("local", trigger, { framework: host, onClose: () => {
      local.abort();
      if (!leaving && editorDraft) { editorDraft = null; void checkpoint(); }
    } });
    if (!sheet || sheet.closed) return;
    window.addEventListener("pagehide", () => { leaving = true; sheet.now(); }, { once: true, signal: local.signal });
    try {
      const { mountLocalTool } = await import("../roof/local-tool.js");
      if (!sheet.closed && !disposed && epoch === state.epoch && owner === state.owner)
        mountLocalTool($("local-tool"), {
          resume:editorDraft, onDraft(value) {
            if (local.signal.aborted || epoch !== state.epoch || !localEnabled) return;
            editorDraft = value;
            return checkpoint();
          },
          signal: local.signal, session: lifetime.signal, request, manage: downloads || !!settingsHost, draft: () => $("prompt").value,
          confirmRemove: title => confirmAction(host, "Remove " + title + " from this browser? You can download it again later."),
          openApp: path => { sheet.now(); if (fw) fw.nav.go(path); else window.location.assign(path); },
        });
    } catch {
      if (!sheet.closed) $("local-status").textContent = "Reconnect and open Hive Local again.";
    }
    return;
  }
  if (name === "follow-through") return openFollowThrough(trigger);
  if (name === "ride-watch") return openRideWatch(trigger);
  if (name === "history") { sheets.closeAll(); navigation(true, { search: false }); return; }
  if (name === "inbox") return openCodingInbox(trigger);
  if (name === "task-options") {
    if (sheets.top()?.el.id === "task-options-dialog") return;
    const review = { generation: state.navigation };
    repositoryReview = review;
    const sheet = openDialog(name, trigger, { onClose: () => {
      review.controller?.abort();
      if (repositoryReview !== review) return;
      repositoryReview = null;
      renderRepositoryDiscovery(null);
      if (!disposed) { fillEnvironmentChoices(); updateComposer(); }
    } });
    if (!sheet?.closed) await resolveReviewRepository(review);
    return;
  }
  if (name === "runs") {
    openDialog("runs", trigger, { onClose: clearRuns });
    return loadRecentRuns();
  }
  const closeBriefs = () => { briefListRequest?.abort(); briefListRequest = null; showBriefList(); };
  openDialog(name, trigger, name === "briefs" ? { onClose: closeBriefs } : undefined);
  try {
    if (name === "settings") { await refreshHealth(); if (state.health.storage?.ready) { await loadSettings(); if (state.health.provider?.keySaved) { const result = await api("models"); fillModels(result.models, result.selected); } } }
    if (name === "usage") await loadUsage();
    if (name === "briefs") await loadBriefs();
    if (name === "schedules") await loadSchedules();
    if (name === "patches") await loadPatches({ reset: true });
    if (name === "environments") await loadEnvironments();
  } catch (error) { toast(errorText(error)); }
}
function clearRuns() {
  runsRequest?.abort();
  runsRequest = null;
  $("runs-list").removeAttribute("aria-busy");
  $("runs-list").replaceChildren();
  feedback("runs-feedback", "");
}
const runKinds = { answer: "Answer", background: "Background answer", coding: "Coding task", scheduled: "Scheduled task" };
const runStatuses = { queued: "Queued", running: "Working", completed: "Completed", incomplete: "Incomplete",
  failed: "Failed", cancelled: "Stopped", skipped: "Skipped", stopping: "Stopping", uncertain: "Outcome unconfirmed" };
const checkpointLabels = {
  queued: "Queued", started: "Started responding", preparing: "Preparing the answer", dispatching: "Starting the response", draft_saved: "Saved a partial answer",
  saved: "Saved the response", requeued: "Recovered before dispatch", resume_queued: "Queued a new attempt",
  reconciled: "Recovered the recorded outcome", interrupted: "Worker interrupted", stop_requested: "Stop requested",
  completed: "Completed", cancelled: "Stopped", stopped: "Stopped", researching: "Researching and verifying", synthesizing: "Combining the findings",
};
const subtaskLabels = { research: "Research", verification: "Verification" };
const runPrefixes = { answer: "a", background: "b", coding: "c", scheduled: "s" };
const runFromReference = reference => {
  const match = /^([abcs])_([A-Za-z0-9_-]{1,80})$/.exec(reference || "");
  return match && (match[1] === "a" || match[2].length <= 38) ? { id: match[2], kind: { a: "answer", b: "background", c: "coding", s: "scheduled" }[match[1]] } : null;
};
const runStatus = run => run.kind === "coding" ? codingStatus(run) : runStatuses[run.status] || "Status unavailable";
const runPath = run => "runs/" + run.kind + "/" + encodeURIComponent(run.id);

async function openRunResult(run, trigger) {
  if (sheets.top()?.el.id === "run-timeline-dialog") sheets.top().now();
  if (sheets.top()?.el.id === "runs-dialog") sheets.top().now();
  if (run.kind === "scheduled") {
    await showPanel("schedules", trigger);
    const task = state.tasks.find(task => task.id === run.scheduleId);
    if (task && sheets.top()?.el.id === "schedules-dialog") await showRuns(task);
  } else if (run.kind === "coding" && run.reviewReady && !codingActive(run)) {
    if (fw) fw.nav.go(fw.nav.href("tasks", run.id));
    else await reviewCodingRun(run.id);
  } else if (run.kind === "background" || run.kind === "answer" && run.messageId) {
    await selectConversation(run.conversationId);
    if (state.activeId === run.conversationId) {
      const message = $("messages").querySelector('[data-message-id="' + CSS.escape(run.messageId) + '"]');
      message?.scrollIntoView({ block: "nearest" });
    }
  } else if (fw) {
    fw.nav.go(fw.nav.href("conversations", run.conversationId));
  } else {
    await selectConversation(run.conversationId);
  }
}
function openRecentRun(run, trigger) {
  if (state.health?.runs?.ready) return openRunTimeline(run, trigger);
  return openRunResult(run, trigger);
}
async function loadRecentRuns() {
  runsRequest?.abort();
  const request = new AbortController(), list = $("runs-list");
  runsRequest = request;
  list.setAttribute("aria-busy", "true");
  feedback("runs-feedback", "Loading runs…");
  try {
    const data = await api("runs", "GET", undefined, { signal: request.signal, timeout: 20000 });
    if (runsRequest !== request) return;
    const rows = data.items.map(run => {
      const kind = runKinds[run.kind];
      const status = node("span", "message-status", runStatus(run));
      status.dataset.status = run.status;
      const open = button("", event => openRecentRun(run, event.currentTarget), "record-open run-open ifl-row hive-disclosure");
      const label = node("span", "ifl-tx");
      const meta = node("small", "record-meta");
      meta.append(node("span", "", kind), recordTime(run.updatedAt));
      label.append(node("b", "", run.title || kind), meta);
      open.append(label, status);
      return open;
    });
    list.replaceChildren(...(rows.length ? rows : [emptyState("No runs yet")]));
    feedback("runs-feedback", "");
  } catch (error) {
    if (runsRequest === request && !error.accountChanged) feedback("runs-feedback", errorText(error), true);
  } finally {
    if (runsRequest === request) {
      runsRequest = null;
      list.removeAttribute("aria-busy");
    }
  }
}
function pauseRunTimeline() {
  if (!runTimeline) return;
  clearTimeout(runTimeline.timer);
  runTimeline.request?.abort();
  runTimeline.stream?.abort();
  runTimeline.request = null;
  runTimeline.stream = null;
}
function clearRunTimeline() {
  pauseRunTimeline();
  runTimeline = null;
  runDraft?.sheet.now();
  for (const id of ["run-heading", "run-state", "run-checkpoint", "run-events", "run-updated", "run-subtask-list"]) $(id).replaceChildren();
  $("run-subtasks").hidden = true;
  for (const id of ["run-open-result", "run-prepare-draft", "run-resume", "run-stop", "run-more", "run-copy-link"]) $(id).hidden = true;
  feedback("run-feedback", "");
}
function openRunTimeline(run, trigger) {
  const reference = runPrefixes[run.kind] + "_" + run.id;
  const link = runFromReference(reference) ? reference : null;
  if (runTimeline?.sheet) runTimeline.sheet.now();
  else if (runTimeline) clearRunTimeline();
  const sheet = openDialog("run-timeline", trigger, { onClose: clearRunTimeline });
  runTimeline = { sheet, ref: run, run: null, after: 0, request: null, timer: null, retry: 0 };
  $("run-heading").textContent = run.title || runKinds[run.kind];
  $("run-state").textContent = "Loading timeline…";
  runTimeline.reference = link;
  $("run-copy-link").hidden = !runTimeline.reference;
  void loadRunTimeline();
}
function renderRunTimeline(run, events, hasMore) {
  $("run-heading").textContent = run.title || runKinds[run.kind];
  const status = [run.plan === "parallel_research" ? "Parallel research" : runKinds[run.kind], run.stopRequested ? "Stopping" : runStatus(run), run.revision > 1 && "Revision " + run.revision].filter(Boolean).join(" · ");
  if ($("run-state").textContent !== status) $("run-state").textContent = status;
  if (run.updatedAt !== runTimeline.updatedAt) {
    runTimeline.updatedAt = run.updatedAt;
    $("run-updated").replaceChildren(recordTime(run.updatedAt));
  }
  const checkpoint = run.status === "queued" && run.kind === "background" ? "Hive will start this run in the background."
    : run.status === "uncertain" && run.kind === "background" ? "Hive could not confirm the outcome of the previous attempt."
    : run.status === "failed" && run.errorCode ? run.errorCode.replaceAll("_", " ") : run.kind === "coding" ? String(run.stage || "").replaceAll("_", " ") : run.plan ? checkpointLabels[run.checkpoint] || "" : "";
  $("run-checkpoint").textContent = [checkpoint, run.kind === "background" && run.status !== "completed" && run.hasDraft ? "A partial answer is saved." : ""].filter(Boolean).join(" ");
  $("run-open-result").hidden = !run.conversationId && !run.scheduleId;
  $("run-open-result").textContent = run.kind === "scheduled" ? "Open scheduled work" : run.kind === "coding" && run.reviewReady && !codingActive(run) ? "Review changes" : "Open conversation";
  $("run-prepare-draft").hidden = !run.draftAvailable || !fw?.workspace?.handoffs;
  $("run-resume").hidden = !run.canResume; $("run-resume").textContent = run.hasDraft ? "Resume from checkpoint" : "Retry run";
  $("run-stop").hidden = !run.canStop;
  $("run-more").hidden = !hasMore;
  renderRunSubtasks(run.subtasks);
  for (const event of events) {
    const item = node("li", "ifl-tx");
    const title = event.checkpoint === "subtask" ? subtaskLabels[event.stage] + " · " + (runStatuses[event.status] || "Updated")
      : event.checkpoint === "stop_requested" ? checkpointLabels.stop_requested
      : run.kind === "coding" ? event.stage?.replaceAll("_", " ") || runStatuses[event.status] : checkpointLabels[event.checkpoint] || runStatuses[event.status];
    const meta = node("small", "record-meta");
    meta.append(recordTime(event.at));
    if (event.revision > 1) meta.append(node("span", "", "Attempt " + event.revision));
    item.append(node("b", "", title || "Run updated"), meta);
    $("run-events").append(item);
  }
}
function renderRunSubtasks(subtasks) {
  if (!Array.isArray(subtasks)) return;
  $("run-subtasks").hidden = !subtasks.length;
  const list = $("run-subtask-list"), signature = JSON.stringify(subtasks);
  if (runTimeline.subtaskSignature === signature) return;
  runTimeline.subtaskSignature = signature;
  const expanded = new Set([...list.querySelectorAll("details[open]")].map(row => row.dataset.step));
  list.replaceChildren(...subtasks.map(step => {
    const title = [subtaskLabels[step.step], runStatuses[step.status]].filter(Boolean).join(" · ");
    if (!step.answer) {
      const row = node("div", "run-subtask");
      row.append(node("b", "", title));
      if (step.errorCode) row.append(node("p", "field-help", step.errorCode.replaceAll("_", " ")));
      return row;
    }
    const row = node("details", "run-subtask"), answer = node("div", "message-content");
    row.dataset.step = step.step;
    row.open = expanded.has(step.step);
    renderAnswer(answer, step.answer, step.sources);
    row.append(node("summary", "", title), answer, sourceList(step.sources));
    return row;
  }));
}
function applyTimeline(timeline, result) {
  const events = result.events.filter(event => event.seq > timeline.after);
  const stamp = JSON.stringify([result.run, result.hasMore]);
  if (events.length || timeline.stamp !== stamp) {
    timeline.stamp = stamp;
    timeline.run = result.run;
    renderRunTimeline(result.run, events, result.hasMore);
  }
  timeline.after = Math.max(timeline.after, result.nextAfter);
  timeline.retry = 0;
  if (result.run.status !== "failed") feedback("run-feedback", timeline.after ? "" : "No timeline events have been saved for this run.");
  else feedback("run-feedback", "This run could not finish.", true);
  return result.run.active && !result.hasMore;
}
async function followRunTimeline(timeline) {
  if (runTimeline !== timeline || timeline.request || timeline.stream || !visible()) return;
  const controller = new AbortController(), epoch = state.epoch;
  timeline.stream = controller;
  const live = () => runTimeline === timeline && timeline.stream === controller && !controller.signal.aborted;
  let follow = true;
  try {
    const path = runPath(timeline.ref) + "?stream=1&after=" + timeline.after;
    const response = await fetch("/hive/api/" + path, {
      credentials: "same-origin", cache: "no-store", signal: controller.signal,
      headers: { Accept: "text/event-stream", "X-Inflite": "1", "X-Hive-Owner": state.owner },
    });
    checkEpoch(epoch);
    if (!live()) return;
    if (!response.ok || !response.headers.get("Content-Type")?.includes("text/event-stream")) {
      const data = await response.json().catch(() => ({}));
      checkEpoch(epoch); inspectOwner(response, data);
      throw Error("The run stream is unavailable.");
    }
    inspectOwner(response, null);
    for await (const packet of streamEvents(response.body, { signal: controller.signal })) {
      checkEpoch(epoch);
      if (!live()) return;
      if (packet.event === "access_denied") { clearPrivateState("Hive is available to InFlite administrators."); return; }
      if (packet.event === "unavailable") throw Error("The run stream is unavailable.");
      if (packet.event === "timeline") {
        follow = applyTimeline(timeline, JSON.parse(packet.data));
        if (!follow) break;
      }
    }
  } catch (_) {
    if (live()) timeline.poll = true;
  } finally {
    if (live()) {
      timeline.stream = null;
      if (follow && visible()) timeline.timer = setTimeout(() => timeline.poll ? loadRunTimeline() : followRunTimeline(timeline), timeline.poll ? 5000 : 400);
    }
  }
}
async function loadRunTimeline() {
  const timeline = runTimeline;
  if (!timeline || timeline.request || !visible()) return;
  clearTimeout(timeline.timer);
  timeline.stream?.abort();
  timeline.stream = null;
  const request = new AbortController();
  timeline.request = request;
  let follow = false;
  try {
    const result = await api(runPath(timeline.ref) + "?after=" + timeline.after, "GET", undefined, { signal: request.signal, timeout: 15000 });
    if (runTimeline !== timeline || timeline.request !== request) return;
    follow = applyTimeline(timeline, result);
  } catch (error) {
    if (runTimeline !== timeline || timeline.request !== request || error.accountChanged) return;
    feedback("run-feedback", errorText(error), true);
    if (!timeline.run) $("run-state").textContent = "Timeline unavailable";
    if (error.status === 404) for (const id of ["run-open-result", "run-prepare-draft", "run-resume", "run-stop"]) $(id).hidden = true;
    timeline.retry++;
    follow = !error.status || error.status >= 500;
  } finally {
    if (runTimeline === timeline && timeline.request === request) {
      timeline.request = null;
      if (follow && visible()) {
        if (!timeline.retry && !timeline.poll) void followRunTimeline(timeline);
        else timeline.timer = setTimeout(loadRunTimeline, timeline.retry ? Math.min(30000, 5000 * (timeline.retry + 1)) : 5000);
      }
    }
  }
}
async function changeRun(event, action) {
  const timeline = runTimeline, run = timeline?.run;
  if (!run) return;
  await busy(event.currentTarget, async () => {
    if (action === "resume" && !await confirmAction(fw, "Start a new attempt using your Hive allowance? The previous result will remain available.")) return;
    if (runTimeline !== timeline) return;
    try { await api(runPath(run) + "/" + action, "POST", { revision: run.revision, ...(action === "resume" ? { confirm: true } : {}) }); }
    finally {
      if (runTimeline === timeline) {
        pauseRunTimeline();
        await loadRunTimeline();
      }
    }
  }, "run-feedback");
}
function clearRunDraft() {
  runDraft?.controller.abort();
  runDraft = null;
  for (const id of ["run-draft-heading", "run-draft-note", "run-draft-preview"]) $(id).replaceChildren();
  $("run-draft-reading").hidden = true;
  $("run-draft-open").disabled = true;
  $("run-draft-target").value = "notes";
  feedback("run-draft-feedback", "");
}

function renderRunDraft() {
  if (!runDraft?.format) return;
  const target = $("run-draft-target").value;
  const preview = runDraft.format(runDraft.result, target);
  $("run-draft-reading").hidden = !preview;
  $("run-draft-open").disabled = !preview;
  if (!preview) return feedback("run-draft-feedback", "A draft could not be prepared for this app.", true);
  $("run-draft-heading").textContent = preview.title;
  $("run-draft-preview").textContent = preview.preview;
  $("run-draft-note").textContent = [preview.kind === "mail-reply" && "This opens a reply to the original message.", preview.excerpt && "This draft contains an excerpt of the run result."].filter(Boolean).join(" ");
  $("run-draft-open").textContent = preview.kind === "mail-reply" ? "Open reply in Mail" : ({ notes: "Open Notes draft", calendar: "Open Calendar draft", mail: "Open Mail draft" })[target];
  feedback("run-draft-feedback", "");
}

async function previewRunDraft(trigger) {
  const run = runTimeline?.run;
  if (!run?.draftAvailable || !fw?.workspace?.handoffs || runDraft) return;
  const sheet = openDialog("run-draft", trigger, { onClose: clearRunDraft });
  if (sheet.closed) return;
  const pending = { sheet, controller: new AbortController(), path: runPath(run) + "/draft?revision=" + run.revision };
  runDraft = pending;
  feedback("run-draft-feedback", "Loading saved result…");
  try {
    const [{ draft }, { runDraftForApp }] = await Promise.all([
      api(pending.path, "GET", undefined, { signal: pending.controller.signal }), import("../roof/handoffs.js"),
    ]);
    if (runDraft !== pending) return;
    pending.result = draft;
    pending.format = runDraftForApp;
    renderRunDraft();
  } catch (error) { if (runDraft === pending && !error.accountChanged) actionableError(error, "run-draft-feedback"); }
}

async function openPreparedDraft(control) {
  const pending = runDraft;
  const target = $("run-draft-target").value;
  const preview = pending?.format?.(pending.result, target);
  if (!preview) return;
  await busy(control, async () => {
    const { draft } = await api(pending.path, "GET", undefined, { signal: pending.controller.signal });
    if (runDraft !== pending || $("run-draft-target").value !== target) return;
    if (JSON.stringify(draft) !== JSON.stringify(pending.result)) {
      pending.result = draft;
      renderRunDraft();
      return feedback("run-draft-feedback", "The saved result changed. Review this updated draft.");
    }
    const opened = await fw.workspace.handoffs.send(preview.app, preview.kind, preview.payload);
    if (runDraft !== pending) return;
    if (opened === false || opened?.ok === false) return feedback("run-draft-feedback", "The destination app could not open. Try again from this preview.", true);
    pending.sheet.now();
  }, "run-draft-feedback");
}
async function loadUsage() {
  const data = await api("usage"), totals = data.totals || {}, limits = data.limits || {};
  $("usage-period").textContent = (data.day ? data.day + " · " : "") + "Daily allowance resets at midnight UTC.";
  const grid = $("usage-totals"); grid.replaceChildren();
  for (const [value, label] of [[`${totals.requests ?? 0} / ${limits.dailyRequestLimit ?? 20}`, "Requests used / allowance"], [money(totals.estimatedCostUsd), "Estimated cost (USD)"], [totals.completed ?? 0, "Completed requests"], [totals.pending ?? 0, "In progress"], [totals.failed ?? 0, "Failed requests"], [(totals.inputTokens ?? 0).toLocaleString() + " / " + (totals.outputTokens ?? 0).toLocaleString(), "Input / output tokens"]]) { const metric = node("div", "metric"); metric.append(node("strong", "", value), node("span", "", label)); grid.append(metric); }
  $("usage-note").textContent = (limits.dailyBudgetUsd != null ? "Daily estimate threshold: " + money(limits.dailyBudgetUsd) + ". " : "") + (totals.unknownCostRequests ? totals.unknownCostRequests + " request(s) have no complete cost estimate. " : "") + "Estimates use reported usage and published rates; provider billing is authoritative.";
  const list = $("usage-requests"); list.replaceChildren();
  for (const request of data.requests || []) { const card = node("article", "record-card"); card.append(node("h3", "", (request.operation || "Request").replaceAll("_", " ")), node("p", "", (request.model || "") + " · " + request.status)); const meta = node("div", "record-meta"); meta.append(node("span", "", timestamp(request.created_at)), node("span", "", money(request.estimated_cost_usd))); card.append(meta); if (request.error_code) card.append(node("p", "", String(request.error_code).replaceAll("_", " "))); list.append(card); }
  if (!list.children.length) list.append(node("p", "muted empty-small", "No requests recorded yet."));
}
async function loadBriefs() {
  briefListRequest?.abort();
  const request = new AbortController(), list = $("briefs-list");
  briefListRequest = request;
  list.setAttribute("aria-busy", "true");
  if (!list.children.length) list.append(emptyState("Loading briefs…"));
  try {
    const data = await api("briefs", "GET", undefined, { signal: request.signal, timeout: 20000 });
    if (briefListRequest !== request) return;
    state.briefs = data.briefs || []; fw?.workspace?.changed();
    const rows = state.briefs.map(brief => {
      const open = button("", () => showBrief(brief.id), "record-open ifl-row hive-disclosure");
      const text = node("span", "ifl-tx");
      text.append(node("b", "", brief.title || "Research brief"), recordTime(brief.created_at));
      open.append(text);
      return open;
    });
    list.replaceChildren(...(rows.length ? rows : [emptyState("No saved briefs yet", "Choose Save as brief on an answer to keep it with its sources.")]));
  } catch (error) {
    if (briefListRequest === request && !error.accountChanged) list.replaceChildren(
      emptyState("Briefs are unavailable", errorText(error), button("Try again", loadBriefs, "quiet-button")));
  } finally {
    if (briefListRequest === request) { briefListRequest = null; list.removeAttribute("aria-busy"); }
  }
}
function showBriefList() {
  briefRequest?.abort(); briefRequest = null;
  $("briefs-list").hidden = false;
  $("brief-detail").hidden = true; $("brief-detail").replaceChildren();

}
async function showBrief(id) {
  briefRequest?.abort();
  const request = new AbortController(), detail = $("brief-detail");
  briefRequest = request;
  detail.hidden = false; $("briefs-list").hidden = true;
  const back = button("All briefs", () => { showBriefList(); $("briefs-list").querySelector("button")?.focus(); }, "quiet-button brief-back");
  detail.replaceChildren(...[back, emptyState("Loading brief…")].filter(Boolean));
  const path = "briefs/" + encodeURIComponent(id);
  try {
    const { brief } = await api(path, "GET", undefined, { signal: request.signal, timeout: 20000 });
    if (briefRequest !== request) return;
    const card = node("article", "brief-card ifl-card"), title = node("h2", "", brief.title || "Research brief");
    const content = node("div", "brief-content message-content");
    renderAnswer(content, brief.answer, brief.sources);
    const actions = node("div", "button-row");
    actions.append(button("Export brief", e => busy(e.currentTarget, () => download(path + "/export", titleFilename(brief.title))), "quiet-button"),
      button("Delete brief", e => busy(e.currentTarget, async () => {
        if (!await confirmAction(fw, "Delete this saved brief?")) return;
        await api(path, "DELETE");
        showBriefList(); await loadBriefs();
      }), "danger-text"));
    card.append(title, recordTime(brief.created_at), content, sourceList(brief.sources), actions);
    detail.replaceChildren(...[back, card].filter(Boolean));
    title.tabIndex = -1; title.focus();
  } catch (error) {
    if (briefRequest === request && !error.accountChanged) detail.replaceChildren(...[back,
      emptyState("Brief unavailable", errorText(error), button("Try again", () => showBrief(id), "quiet-button"))].filter(Boolean));
  }
}
async function loadContextSources() {
  const repository = $("repository").value, kind = $("context-kind").value, ref = $("context-ref").value.trim(), generation = ++state.contextLoad;
  if (!repository) return feedback("context-feedback", "Select a repository in the conversation first.", true);
  $("context-repository").textContent = repository; feedback("context-feedback", "Loading sources…"); $("context-list").replaceChildren();
  try {
    const query = new URLSearchParams({ repository }); if (ref) query.set("ref", ref);
    const data = await api("repositories/" + ({ file: "tree", pull: "pulls", job: "jobs" })[kind] + "?" + query);
    if (generation !== state.contextLoad) return;
    state.contexts = (data.files || data.pulls || data.jobs || []).map(item => ({ ...item, kind, repository, ...(kind === "file" ? { ref: data.ref || ref || item.ref } : {}) }));
    renderContextSources(); feedback("context-feedback", data.truncated ? "Showing a bounded selection. Enter a more specific revision if needed." : state.contexts.length + " sources available.");
  } catch (error) { if (generation === state.contextLoad) feedback("context-feedback", errorText(error), true); }
}
function renderContextSources() {
  const list = $("context-list"), query = $("context-search").value.trim().toLowerCase(); list.replaceChildren();
  state.contexts.forEach((item, index) => { const label = item.path || (item.kind === "pull" ? "#" + item.number + " " + item.title : item.name + " · " + (item.conclusion || item.status)); if (query && !label.toLowerCase().includes(query)) return; const row = node("label", "context-choice"), check = node("input"); check.type = "checkbox"; check.value = String(index); const text = node("span", "", label); if (item.ref || item.head_sha) text.append(node("small", "", "Revision " + (item.ref || item.head_sha).slice(0, 12))); if (item.size) text.append(node("small", "", Math.ceil(item.size / 1024) + " KB")); row.append(check, text); list.append(row); });
  if (!list.children.length) list.append(node("p", "muted empty-small", "No matching sources."));
}
async function attachSelectedContext(control) {
  await busy(control, async () => {
    const selected = [...$("context-list").querySelectorAll("input:checked")].map(el => state.contexts[Number(el.value)]).filter(Boolean);
    if (!selected.length) throw Error("Choose at least one source."); if (selected.length + state.context.length > 6) throw Error("Attach up to six sources at a time.");
    const repository = $("repository").value, generation = state.navigation;
    for (const selectedSource of selected) {
      const descriptor = contextDescriptor(selectedSource); const query = new URLSearchParams(Object.entries(descriptor).filter(([, value]) => value != null).map(([key, value]) => [key, String(value)]));
      const result = await api("repositories/context?" + query), source = { ...descriptor, ...result.context };
      if ($("repository").value !== repository || generation !== state.navigation) throw Error("The conversation changed. Choose context again.");
      const key = JSON.stringify(contextDescriptor(source)); if (!state.context.some(c => JSON.stringify(contextDescriptor(c)) === key)) state.context.push(source);
    }
    renderContextChips(); updateComposer();
    const sheet = sheets.top();
    if (sheet?.el.id === "context-dialog") sheet.now();
    toast("Sources added.");
  }, "context-feedback");
}
async function loadPatches({ reset = false } = {}) {
  if (reset) {
    state.codingReview = null;
    $("patches-title").textContent = "Draft changes"; $("close-patches").setAttribute("aria-label", "Close draft changes");
    $("patches-list").hidden = false; $("patch-detail").hidden = true; $("review-toolbar").hidden = true; feedback("patch-feedback", "");
  }
  const data = await api("patches"), list = $("patches-list"); list.replaceChildren();
  for (const run of state.codingRuns.filter(item => item.reviewReady || item.pullRequest)) { const card = node("article", "record-card"), open = button("", () => reviewCodingRun(run.id), "record-open"); open.append(node("h3", "", run.prompt), node("p", "", run.repository + " · " + codingStatus(run))); card.append(open); list.append(card); }
  for (const patch of data.patches || []) { const card = node("article", "record-card"), open = button("", () => showPatch(patch.id), "record-open"); open.append(node("h3", "", patch.title || "Draft changes"), node("p", "", patch.repository + " · " + patch.status)); card.append(open); list.append(card); }
  if (!list.children.length) list.append(node("p", "muted empty-small", "No changes to review here. Open a Developer conversation to start or reconnect to a coding task."));
}
function patchFiles(patch) { if (Array.isArray(patch.files)) return patch.files; try { return JSON.parse(patch.files_json || "[]"); } catch { return []; } }
async function showPatch(id, known) {
  try {
    state.codingReview = null;
    const patch = known || (await api("patches/" + encodeURIComponent(id))).patch; state.selectedPatch = patch;
    const detail = $("patch-detail"); detail.replaceChildren(); detail.hidden = false; detail.append(node("h3", "", patch.title || "Draft changes"), node("p", "muted", patch.repository + " · base " + String(patch.baseSha || patch.base_sha || "").slice(0, 12)));
    const summary = node("div", "message-content brief-content"); renderAnswer(summary, patch.summary || ""); detail.append(summary);
    for (const file of patchFiles(patch)) { const section = node("details", "patch-file"); section.append(node("summary", "", file.path), node("pre", "", file.diff || "Before\n" + (file.before || "") + "\n\nAfter\n" + (file.after || file.content || ""))); detail.append(section); }
    const plan = node("div", "message-content brief-content"); const testPlan = patch.testPlan || patch.test_plan || ""; renderAnswer(plan, "### Validation plan\n" + (Array.isArray(testPlan) ? testPlan.map(x => "- " + x).join("\n") : testPlan)); detail.append(plan);
    if (patch.url && safeUrl(patch.url)) { const a = node("a", "", "Open draft pull request ↗"); a.href = safeUrl(patch.url); a.target = "_blank"; a.rel = "noopener noreferrer"; detail.append(a); }
    else { detail.append(node("p", "field-help", "Review every file above. Publishing creates a new branch and a draft pull request for this exact change.")); const publish = button("Create draft pull request", e => busy(e.currentTarget, async () => { if (!await confirmAction(fw, "Publish these reviewed changes to a new branch and create a draft pull request in " + patch.repository + "?")) return; const result = await api("patches/" + encodeURIComponent(patch.id) + "/publish", "POST", { confirm: true }); await showPatch(patch.id, { ...patch, ...result, status: "published" }); await loadPatches(); feedback("patch-feedback", "Draft pull request created."); }), "primary-button"); publish.disabled = !state.health?.github?.connected || !["draft", "ready"].includes(patch.status || "draft"); detail.append(publish); if (!state.health?.github?.connected) detail.append(node("p", "field-help", "Connect GitHub in Settings to publish.")); }
    detail.scrollIntoView({ block: "start", behavior: "smooth" });
  } catch (error) { feedback("patch-feedback", errorText(error), true); }
}
function codingActive(run) { return ["preparing", "running", "waiting", "uncertain", "publishing"].includes(run.status); }
function codingCanPublish(run) {
  if (!run.reviewReady || run.pullRequest || run.publicationBlocked) return false;
  if (run.status === "publishing") return Number.isFinite(run.publishRetryAt) && Date.now() >= run.publishRetryAt;
  return ["completed", "failed", "cancelled"].includes(run.status);
}
function codingStatus(run) { if (run.reviewReady && run.status !== "published" && !codingActive(run)) return "Ready to review"; return ({ preparing: "Preparing workspace", running: "Working", waiting: "Waiting", completed: "Completed", failed: "Failed", cancelled: "Stopped", uncertain: "Checking task state", publishing: "Creating pull request", published: "Published" })[run.status] || "Checking task state"; }
function closeCodingInbox(inbox) {
  if (!inbox || codingInbox !== inbox) return;
  inbox.controller?.abort();
  clearTimeout(inbox.timer);
  codingInbox = null;
  $("inbox-list").replaceChildren();
  $("inbox-list").removeAttribute("aria-busy");
  $("refresh-inbox").removeAttribute("aria-busy");
}
function openCodingInbox(trigger) {
  if (codingInbox) return;
  const inbox = { next: null, controller: null, filter: null };
  codingInbox = inbox;
  inbox.sheet = openDialog("inbox", trigger, { onClose: () => closeCodingInbox(inbox) });
  loadCodingInbox();
}
async function openTaskConversation(run) {
  codingInbox?.sheet?.now();
  state.taskExpanded.set(run.id, true);
  await selectConversation(run.conversationId);
  if (state.activeId === run.conversationId) {
    const card = [...$("messages").querySelectorAll("[data-run-id]")].find(el => el.dataset.runId === run.id);
    card?.scrollIntoView({ block: "nearest" });
    card?.querySelector("summary")?.focus({ preventScroll: true });
  }
}
function inboxTask(run) {
  const card = node("article", "record-card inbox-task"), heading = node("div", "inbox-task-heading");
  const status = node("span", "message-status", run.kind ? runStatus(run) : codingStatus(run));
  if (run.kind === "coding" && run.status === "waiting") status.textContent = "Needs attention";
  status.dataset.status = run.status;
  heading.append(node("h3", "", run.title || runKinds[run.kind] || "Coding task"), status);
  const meta = node("div", "record-meta");
  meta.append(node("p", "muted", [runKinds[run.kind], run.repository, run.baseBranch].filter(Boolean).join(" · ")), recordTime(run.updatedAt));
  card.append(heading, meta);
  const actions = node("div", "button-row");
  if (run.reviewReady && (!codingActive(run) || run.status === "publishing")) {
    actions.append(button("Review changes", event => reviewCodingRun(run.id, { inboxTrigger: event.currentTarget }), "primary-button"));
  }
  const open = button(run.kind ? "Timeline" : "Open conversation", event => run.kind ? openRecentRun(run, event.currentTarget) : openTaskConversation(run), "text-button inbox-open-conversation");
  actions.append(open);
  card.append(actions);
  return card;
}
async function loadCodingInbox({ more = false } = {}) {
  const inbox = codingInbox;
  if (!inbox || more && (!inbox.next || inbox.controller)) return;
  inbox.controller?.abort();
  clearTimeout(inbox.timer);
  const controller = new AbortController(), list = $("inbox-list"), loadMore = $("more-inbox");
  inbox.controller = controller;
  const current = () => codingInbox === inbox && inbox.controller === controller;
  const filter = $("inbox-filter").value, keepRows = filter === inbox.filter && !!list.querySelector(".inbox-task");
  const params = new URLSearchParams({ filter });
  for (const control of all("[data-inbox-filter]")) control.setAttribute("aria-pressed", String(control.dataset.inboxFilter === filter));
  if (more) params.set("before", inbox.next);
  else if (!keepRows) { inbox.next = null; list.replaceChildren(); loadMore.hidden = true; }
  list.setAttribute("aria-busy", "true");
  $("refresh-inbox").setAttribute("aria-busy", "true");
  loadMore.disabled = true;
  feedback("inbox-feedback", keepRows ? "" : "Loading tasks…");
  try {
    const data = await api((fw ? "runs?" : "coding/inbox?") + params, "GET", undefined, { signal: controller.signal, timeout: 30000 });
    if (!current()) return;
    const runs = fw ? data.items || [] : data.runs || [];
    const signature = JSON.stringify([filter, runs]);
    if (more || !keepRows || inbox.signature !== signature || inbox.extended) {
      const cards = runs.map(inboxTask);
      if (more) list.append(...cards); else list.replaceChildren(...cards);
      if (more) cards[0]?.querySelector("button")?.focus();
    }
    inbox.signature = signature;
    inbox.extended = more;
    inbox.next = data.next; inbox.filter = filter;
    if (!list.children.length) {
      list.append(emptyState(filter === "all" ? "No tasks yet" : "No tasks match this status"));
    }
    feedback("inbox-feedback", "");
  } catch (error) {
    if (current() && !error.accountChanged) feedback("inbox-feedback", errorText(error), true);
  } finally {
    if (current()) {
      inbox.controller = null;
      list.removeAttribute("aria-busy");
      $("refresh-inbox").removeAttribute("aria-busy");
      loadMore.hidden = !inbox.next;
      loadMore.disabled = false;
      if (fw && !inbox.extended && visible()) inbox.timer = setTimeout(() => { if (visible()) void loadCodingInbox(); }, 15000);
    }
  }
}
function detachCodingObserver() {
  const observer = state.codingObserver; state.codingObserver = null; state.codingLoading = false;
  if (observer) { clearTimeout(observer.timer); observer.controller.abort(); }
}
function codingViewCurrent(observer) { return state.codingObserver === observer && observer.epoch === state.epoch && observer.navigation === state.navigation && observer.conversationId === state.activeId && visible(); }
function invalidateCodingReview(run) {
  const review = state.codingReview;
  if (!review?.run || review.id !== run.id) return;
  if (review.run.revision === run.revision && run.reviewReady && review.run.status === run.status && review.run.publishRetryAt === run.publishRetryAt) return;
  review.stale = true;
  const publish = $("publish-coding"); if (publish) publish.disabled = true;
  feedback("patch-feedback", "This task has changed. Refresh the review before publishing.");
}
function acceptCodingRun(run) {
  if (!run || run.conversationId !== state.activeId) return;
  state.codingLoadError = "";
  const index = state.codingRuns.findIndex(item => item.id === run.id);
  if (index < 0) state.codingRuns.push(run); else state.codingRuns[index] = run;
  invalidateCodingReview(run); renderCodingRuns(); updateComposer();
}
async function observeCodingRuns({ restore = true } = {}) {
  detachCodingObserver();
  if (!state.activeId || !state.privateReady || state.health?.coding?.storageReady !== true || !visible()) return;
  const observer = { epoch: state.epoch, navigation: state.navigation, conversationId: state.activeId, controller: new AbortController(), failures: 0, timer: null };
  state.codingObserver = observer;
  const poll = async (loadList = false) => {
    if (!codingViewCurrent(observer)) return;
    if (loadList) { state.codingLoading = true; updateComposer(); }
    try {
      if (loadList) {
        const data = await api("coding/runs?conversationId=" + encodeURIComponent(observer.conversationId), "GET", undefined, { signal: observer.controller.signal, timeout: 30000 });
        if (!codingViewCurrent(observer)) return;
        state.codingRuns = (data.runs || []).filter(run => run?.conversationId === observer.conversationId);
      } else {
        const results = await Promise.allSettled(state.codingRuns.filter(codingActive).map(run => api("coding/runs/" + encodeURIComponent(run.id), "GET", undefined, { signal: observer.controller.signal, timeout: 120000 })));
        if (!codingViewCurrent(observer)) return;
        let failure;
        for (const result of results) {
          if (result.status === "rejected") { failure ||= result.reason; continue; }
          const run = result.value.run, index = state.codingRuns.findIndex(item => item.id === run?.id);
          if (index >= 0 && run.conversationId === observer.conversationId) state.codingRuns[index] = run;
        }
        if (failure) throw failure;
      }
      observer.failures = 0; state.codingLoadError = "";
      for (const run of state.codingRuns) invalidateCodingReview(run);
    } catch (error) {
      if (!codingViewCurrent(observer) || error.accountChanged) return;
      observer.failures++; state.codingLoadError = "Progress could not be refreshed. The task may still be running. Reconnecting… " + errorText(error);
    } finally {
      if (codingViewCurrent(observer)) {
        state.codingLoading = false; renderCodingRuns(); updateComposer();
        if (observer.failures || state.codingRuns.some(codingActive)) observer.timer = setTimeout(() => poll(observer.failures > 0 && loadList), Math.min(30000, 5000 * 2 ** observer.failures));
      }
    }
  };
  if (restore) await poll(true); else if (state.codingRuns.some(codingActive)) observer.timer = setTimeout(() => poll(), 5000);
}
function codingChecks(checks = [], { prefix = "", opened = new Set() } = {}) {
  const section = node("section", "coding-checks"); section.append(node("h4", "", "Executed commands"));
  if (!checks.length) { section.append(node("p", "field-help", "No command results have been reported. Tests are not verified.")); return section; }
  const succeeded = checks.filter(check => check.exitCode === 0).length, failed = checks.filter(check => Number.isInteger(check.exitCode) && check.exitCode !== 0).length;
  section.append(node("p", "checks-totals", succeeded + " succeeded" + (failed ? " · " + failed + " failed" : "") + (checks.length - succeeded - failed ? " · " + (checks.length - succeeded - failed) + " pending or unreported" : "")));
  for (const [index, check] of checks.entries()) {
    const details = node("details", "coding-check"), summary = node("summary"), exit = Number.isInteger(check.exitCode) ? " · exit " + check.exitCode : " · no exit code reported";
    details.dataset.disclosure = prefix + ":command:" + index; details.open = opened.has(details.dataset.disclosure);
    summary.append(node("code", "", check.command || "Command"), node("span", "check-result", (check.outcome || check.status || "unknown") + exit)); details.append(summary); details.dataset.outcome = check.exitCode === 0 ? "success" : Number.isInteger(check.exitCode) ? "failed" : "unknown";
    if (check.command) details.append(node("code", "command-full", check.command));
    details.append(node("pre", "", check.output || "No output was recorded."));
    if (check.outputTruncated || check.truncated) details.append(node("p", "field-help", "This command or its output was truncated in the activity record.")); section.append(details);
  }
  return section;
}
function pullRequestLink(pullRequest) {
  const href = safeUrl(pullRequest?.url); if (!href) return null;
  const link = node("a", "", "Open draft pull request"); link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer"; return link;
}
function prepareTaskRecovery(run, continuing, restoreRevision = null, check = null) {
  if ($("repository").value !== run.repository) { state.context = []; setRepository(run.repository); renderContextChips(); }
  state.codingContinuation = continuing ? run.id : null; state.codingRestart = continuing ? null : { id: run.id, restoreRevision, checkId: check?.id };
  if (check) {
    const instruction = "Investigate and fix the failed GitHub check. Run the relevant checks and prepare the changes for review.";
    $("prompt").value = [instruction, $("prompt").value.trim()].filter(Boolean).join("\n\n");
  } else if (!continuing) $("prompt").value = run.prompt || "";
  fillEnvironmentChoices();
  resizePrompt(); updateComposer(); $("prompt").focus();
  toast(continuing ? "Add the next instruction to continue this workspace." : check ? "Review the instruction, then start the follow-up." : restoreRevision ? "Review the instruction before restoring your saved changes." : "Review the task, then start again in a fresh workspace.");
}
function taskRecoveryText(run) {
  if (run.recovery?.reason) return run.recovery.reason;
  if (run.status === "cancelled") return run.canContinue ? "This task was stopped. Its cloud workspace is available to continue." : "This task was stopped. Start again to use a fresh cloud workspace.";
  if (run.status === "failed") return run.canContinue ? "The task needs attention. You can continue in the same workspace with another instruction." : "The task could not finish. Review the error, then start again in a fresh workspace.";
  if (run.status === "completed" && !run.summary) return run.reviewReady ? "Changes are ready for your review." : "This task finished without saved file changes.";
  return "";
}
async function loadTaskChanges(run, panel) {
  if (panel.dataset.loaded || !run.reviewReady) return;
  const epoch = state.epoch, generation = state.navigation, key = run.id + ":" + run.revision;
  panel.dataset.loaded = "loading"; panel.replaceChildren(node("p", "field-help", "Loading changed files…"));
  try {
    let data = state.taskChanges.get(key);
    if (!data) {
      data = await api("coding/runs/" + encodeURIComponent(run.id) + "/changes");
      checkEpoch(epoch);
      if (generation !== state.navigation) return;
      if (data.run.revision === run.revision) state.taskChanges.set(key, data);
    }
    if (!panel.isConnected || epoch !== state.epoch || generation !== state.navigation) return;
    const current = state.codingRuns.find(item => item.id === run.id);
    if (!current || current.revision !== run.revision || data.run.revision !== run.revision || !data.run.reviewReady || !current.reviewReady) { panel.dataset.loaded = ""; panel.replaceChildren(node("p", "field-help", "The task changed. Reopen its changes after it finishes.")); return; }
    panel.replaceChildren(); const files = data.files || [];
    panel.append(node("p", "field-help", files.length + " changed file" + (files.length === 1 ? "" : "s")));
    for (const file of files) {
      const details = node("details", "patch-file task-file"), summary = node("summary"), output = node("pre", "", "Open to load the diff.");
      summary.append(node("span", "file-operation", file.operation || "modify"), node("span", "file-path", file.path)); details.append(summary, output);
      let loaded = false, loading = false;
      details.addEventListener("toggle", async () => {
        if (!details.open || loaded || loading) return; loading = true; output.textContent = "Loading diff…";
        try {
          const diff = await api(codingDiffPath(run, file)); checkEpoch(epoch);
          if (!details.isConnected || generation !== state.navigation) return;
          output.textContent = (diff.binary ? "Binary file. A text diff is unavailable." : diff.diff || "No text diff was recorded.") + (diff.diffTruncated ? "\n\nDiff preview truncated. The full file is retained for publication." : ""); loaded = true;
        } catch (error) { if (!error.accountChanged && details.isConnected) output.textContent = errorText(error); } finally { loading = false; }
      }); panel.append(details);
    }
    if (!files.length) panel.append(node("p", "field-help", "No file changes were saved for this revision."));
    panel.append(button("Review changes", event => busy(event.currentTarget, () => reviewCodingRun(run.id)), "quiet-button")); panel.dataset.loaded = "true";
  } catch (error) { if (!error.accountChanged && panel.isConnected && epoch === state.epoch) { panel.dataset.loaded = ""; panel.replaceChildren(node("p", "message-error", errorText(error)), button("Retry loading changes", () => loadTaskChanges(run, panel), "text-button")); } }
}
function renderCodingRuns() {
  const container = $("messages"), previous = $("coding-runs"), scrollTop = container.scrollTop;
  const nearBottom = isAtLatest(container, 24);
  if (!state.codingRuns.length && !state.codingLoadError) { previous?.remove(); if (!localTurns.length && !state.messages.length && !threadView?.background.size && !threadView?.receipts.size && !container.querySelector(".welcome, .empty-conversation")) renderMessages(); else updateLatestControl(); return; }
  const flags = [state.health?.coding?.ready, state.health?.coding?.backgroundAvailable, state.conversation?.archived];
  const signature = JSON.stringify([state.codingRuns, state.codingLoadError, flags]);
  if (codingSnapshots.get(previous) === signature) return;
  const previousCards = new Map([...previous?.children || []].filter(el => el.dataset.runId).map(el => [el.dataset.runId, el]));
  const opened = new Set([...previous?.querySelectorAll("details[open]") || []].map(el => el.dataset.disclosure).filter(Boolean));
  const focused = previous?.contains(document.activeElement) ? { id: document.activeElement.id, runId: document.activeElement.closest("[data-run-id]")?.dataset.runId, role: document.activeElement.getAttribute("role"), text: document.activeElement.textContent } : null;
  const list = node("section", "coding-runs"); list.id = "coding-runs"; list.setAttribute("aria-label", "Coding tasks"); codingSnapshots.set(list, signature);
  if (state.codingLoadError) { const notice = node("div", "notice-inline coding-reconnect"); notice.append(node("p", "", state.codingLoadError), button("Reconnect", () => observeCodingRuns())); list.append(notice); }
  const runs = [...state.codingRuns].sort((a, b) => Number(a.createdAt) - Number(b.createdAt) || String(a.id).localeCompare(String(b.id)));
  for (const run of runs) {
    const snapshot = JSON.stringify([run, flags]), old = previousCards.get(run.id);
    if (codingSnapshots.get(old) === snapshot) { list.append(old); continue; }
    const card = node("details", "coding-run"), heading = node("div", "coding-run-heading"); card.dataset.runId = run.id; card.dataset.disclosure = run.id + ":task"; card.open = state.taskExpanded.has(run.id) ? state.taskExpanded.get(run.id) : run === runs[runs.length - 1]; card.addEventListener("toggle", () => { if (card.isConnected) state.taskExpanded.set(run.id, card.open); });
    codingSnapshots.set(card, snapshot);
    const status = node("span", "message-status", codingStatus(run)); status.dataset.status = run.status; status.setAttribute("role", "status"); heading.append(node("h3", "", run.prompt?.split("\n")[0].slice(0, 140) || "Coding task"), status);
    const cloudState = run.cloud?.label || ({ preparing: "Preparing cloud workspace", running: "Cloud workspace running", waiting: "Cloud workspace waiting", completed: run.canContinue ? "Cloud workspace available" : "Cloud task completed", cancelled: run.canContinue ? "Cloud workspace available" : "Cloud task stopped", failed: "Cloud task needs attention", published: "Changes published" })[run.status] || "Cloud workspace";
    const metadata = node("div", "task-metadata"); metadata.append(node("span", "task-repository", run.repository), node("span", "task-branch", run.baseBranch || run.environment?.branch || "Default branch"));
    const taskHeading = node("summary", "task-switch"); taskHeading.append(heading, metadata); card.append(taskHeading);
    if (run.error?.message) card.append(node("p", "message-error", run.error.message));
    const tabs = node("div", "task-tabs"), panels = node("div", "task-panels"); tabs.setAttribute("role", "tablist"); tabs.setAttribute("aria-label", "Task details");
    const parts = new Map(), controls = new Map(); const chosen = state.taskTabs.get(run.id) || "overview";
    for (const [name, label] of [["overview", "Overview"], ["activity", "Activity"], ["changes", "Changes"], ["checks", "Checks"]]) {
      const panel = node("section", "task-panel"), control = button(label, () => selectTaskTab(name));
      panel.id = "task-" + run.id + "-" + name; panel.setAttribute("role", "tabpanel"); panel.setAttribute("aria-labelledby", panel.id + "-tab"); panel.hidden = chosen !== name;
      control.id = panel.id + "-tab"; control.setAttribute("role", "tab"); control.setAttribute("aria-controls", panel.id); control.setAttribute("aria-selected", String(chosen === name)); control.tabIndex = chosen === name ? 0 : -1;
      control.addEventListener("keydown", event => { const names = [...parts.keys()]; let next = names.indexOf(name); if (event.key === "ArrowRight") next = (next + 1) % names.length; else if (event.key === "ArrowLeft") next = (next + names.length - 1) % names.length; else if (event.key === "Home") next = 0; else if (event.key === "End") next = names.length - 1; else return; event.preventDefault(); selectTaskTab(names[next]); controls.get(names[next]).focus(); });
      parts.set(name, panel); controls.set(name, control); tabs.append(control); panels.append(panel);
    }
    function selectTaskTab(name) { state.taskTabs.set(run.id, name); for (const [key, panel] of parts) { panel.hidden = key !== name; const control = controls.get(key); control.setAttribute("aria-selected", String(key === name)); control.tabIndex = key === name ? 0 : -1; } if (name === "changes") loadTaskChanges(run, parts.get(name)); }
    const overview = parts.get("overview");
    overview.append(node("p", "task-cloud-state", cloudState + (run.environment?.name ? " · " + run.environment.name : "")));
    if (run.stage && codingActive(run)) { const progress = node("div", "task-progress"); progress.append(node("span", "task-progress-indicator"), node("p", "coding-stage", String(run.stage).replaceAll("_", " "))); overview.append(progress); }
    if (run.summary) { const summary = node("div", "message-content"); renderAnswer(summary, run.summary); overview.append(summary); }
    const recovery = taskRecoveryText(run); if (recovery) overview.append(node("p", "task-recovery", recovery));
    const changes = run.changes || {}; if (run.reviewReady) overview.append(node("p", "coding-change-count", (changes.added || 0) + " added · " + (changes.modified || 0) + " modified · " + (changes.deleted || 0) + " deleted"));
    if (codingActive(run) && run.activity?.length) { const latest = run.activity[run.activity.length - 1]; overview.append(node("p", "task-latest", [latest.label, latest.detail || latest.text].filter(Boolean).join(": "))); }
    const details = node("details", "task-workspace-details"); details.dataset.disclosure = run.id + ":workspace"; details.open = opened.has(details.dataset.disclosure); details.append(node("summary", "", "Workspace details"), node("p", "field-help", "OpenAI-hosted Linux workspace · " + (run.environment?.machine || "medium") + " machine"), node("p", "field-help", run.environment?.name || "Default environment"));
    if (run.baseSha) details.append(node("p", "field-help", "Source commit " + run.baseSha));
    if (run.environment?.setupCommand) details.append(node("pre", "", "Setup: " + run.environment.setupCommand));
    if (run.environment?.testCommand) details.append(node("pre", "", "Verification: " + run.environment.testCommand));
    details.append(node("p", "field-help", "Workspace reuse lasts while the cloud session is available."));
    if (run.savedCheckpoint) details.append(node("p", "field-help", "Saved revision " + run.savedCheckpoint.revision + " · " + timestamp(run.savedCheckpoint.savedAt)));
    if (run.checkFollowUp) details.append(node("p", "field-help", `Follow-up for ${run.checkFollowUp.name} · ${run.checkFollowUp.headSha.slice(0, 12)}`));
    overview.append(details);
    if (run.prompt?.includes("\n") || run.prompt?.length > 140) { const instruction = node("details", "task-instructions"); instruction.append(node("summary", "", "Task instructions"), node("p", "coding-prompt", run.prompt)); overview.append(instruction); }
    const activity = parts.get("activity"), entries = node("ol", "task-activity-list");
    for (const entry of run.activity || []) { const item = node("li"); item.append(node("strong", "", entry.label || entry.type || "Activity")); if (entry.detail || entry.text) item.append(node("p", "", (entry.detail || entry.text) + (entry.truncated ? " (truncated)" : ""))); entries.append(item); }
    activity.append(entries); if (!entries.children.length) activity.append(node("p", "field-help", codingActive(run) ? "Activity will appear as Hive prepares and works in the cloud workspace." : "No activity was reported for this task."));
    parts.get("checks").append(codingChecks(run.checks, { prefix: run.id, opened }));
    if (run.pullRequest) parts.get("checks").append(button("View GitHub checks", event => busy(event.currentTarget, () => reviewCodingRun(run.id, { focusChecks: true })), "quiet-button"));
    parts.get("changes").append(node("p", "field-help", codingActive(run) ? "File changes become available when Hive finishes this task." : "This task has no saved file changes to review."));
    card.append(tabs, panels);
    const actions = node("div", "button-row coding-actions");
    if (run.reviewReady) actions.append(button("Review changes", e => busy(e.currentTarget, () => reviewCodingRun(run.id)), "primary-button"));
    if (run.canContinue && !state.conversation?.archived) actions.append(button("Continue task", () => prepareTaskRecovery(run, true), "quiet-button"));
    if (!run.incident && (run.recovery?.action === "restart" || ["failed", "cancelled"].includes(run.status)) && !codingActive(run) && !state.conversation?.archived) {
      if (run.savedCheckpoint) actions.append(button("Restore saved changes", () => prepareTaskRecovery(run, false, run.savedCheckpoint.revision), "quiet-button"));
      actions.append(button("Start again", () => prepareTaskRecovery(run, false), run.canContinue || run.savedCheckpoint ? "text-button" : "primary-button"));
    }
    if (run.status === "failed" && /access|permission|provider|credential/.test(run.error?.code || "")) actions.append(button("Connection settings", event => showPanel("settings", event.currentTarget), "text-button"));
    if (["preparing", "running", "waiting", "uncertain"].includes(run.status)) actions.append(button("Stop task", e => busy(e.currentTarget, async () => { detachCodingObserver(); try { const result = await api("coding/runs/" + encodeURIComponent(run.id) + "/cancel", "POST", {}); acceptCodingRun(result.run); } finally { await observeCodingRuns({ restore: false }); } }), "danger-text"));
    const link = pullRequestLink(run.pullRequest); if (link) actions.append(link); card.append(actions);
    if (codingActive(run)) card.append(node("p", "task-away-note field-help", state.health?.coding?.backgroundAvailable ? "Runs in the cloud. You can return to this task later." : run.status === "preparing" ? "Keep Hive open while the workspace prepares. Leaving does not cancel this task." : "Running in the cloud. Leaving does not cancel this task; return here for results."));
    card.append(node("p", "task-updated", "Updated " + timestamp(run.updatedAt || run.createdAt))); list.append(card);
    if (chosen === "changes") queueMicrotask(() => loadTaskChanges(run, parts.get("changes")));
  }
  container.querySelector(".welcome, .empty-conversation")?.remove(); if (previous) previous.replaceWith(list); else container.append(list);
  if (nearBottom) jumpToLatest();
  else { container.scrollTop = scrollTop; updateLatestControl(); }
  if (focused) {
    const candidate = focused.id ? $(focused.id) : [...list.querySelectorAll("[data-run-id]")].find(item => item.dataset.runId === focused.runId)?.querySelectorAll("button, summary, a");
    const control = candidate instanceof Element ? candidate : [...candidate || []].find(item => item.textContent === focused.text && item.getAttribute("role") === focused.role);
    if (control && list.contains(control)) control.focus({ preventScroll: true });
  }
}
async function startCodingTask() {
  const control = $("start-coding");
  if (control.disabled || control.hidden || state.codingDispatching || !codeRequested()) return;
  const epoch = state.epoch, navigation = state.navigation, originId = state.activeId, prompt = $("prompt").value.trim(), repository = currentRepository(), continuation = state.codingContinuation, restart = state.codingRestart, environmentId = state.environmentId;
  state.codingDispatching = true; feedback("start-coding-feedback", "Starting task…"); updateComposer();
  try {
    const boundRepository = repository === $("repository").value ? repository : "";
    const conversation = await ensureConversation({ prompt, mode: "developer", repository: boundRepository }); checkEpoch(epoch);
    const path = continuation ? "coding/runs/" + encodeURIComponent(continuation) + "/continue" : "coding/runs";
    if (restart && restart.submission?.prompt !== prompt) restart.submission = { prompt, id: uuid() };
    const recovery = restart ? { retryFromRunId: restart.id, ...(restart.restoreRevision ? { restoreRevision: restart.restoreRevision } : {}), ...(restart.checkId ? { checkId: restart.checkId } : {}) } : environmentId ? { environmentId } : {};
    const result = await api(path, "POST", { ...(continuation ? {} : { conversationId: conversation.id, repository, ...recovery }), requestId: restart?.submission.id || uuid(), prompt }); checkEpoch(epoch);
    if (navigation === state.navigation && state.activeId === conversation.id) {
      feedback("start-coding-feedback", "");
      if (sheets.top()?.el.id === "task-options-dialog") sheets.top().now();
      if ($("prompt").value.trim() === prompt) { $("prompt").value = ""; $("conversation-context-consent").checked = true; }
      state.drafts.delete(originId || "new"); state.codingContinuation = null; state.codingRestart = null; fillEnvironmentChoices(); resizePrompt(); acceptCodingRun(result.run); await observeCodingRuns({ restore: false });
    }
    loadThreads().catch(() => {});
  } catch (error) {
    if (!error.accountChanged && epoch === state.epoch && navigation === state.navigation) {
      feedback("start-coding-feedback", errorText(error), true);
      if (state.activeId) await observeCodingRuns();
    }
  } finally { if (epoch === state.epoch) { state.codingDispatching = false; updateComposer(); } }
}
function codingDiffPath(run, file) {
  return "coding/runs/" + encodeURIComponent(run.id) + "/diff?" + new URLSearchParams({ path: file.path, revision: run.revision });
}
const githubCheckLabels = { success: "Passed", failure: "Failed", timed_out: "Timed out", startup_failure: "Could not start", action_required: "Action required", cancelled: "Cancelled", skipped: "Skipped", neutral: "Neutral", stale: "Stale", in_progress: "Running", queued: "Queued", pending: "Pending", completed: "Completed" };

function addDraftChecks(detail, review, run, current, focusChecks = false) {
  const section = node("section", "coding-checks github-checks"), header = node("div", "github-check-header"), title = node("h4", "", "GitHub checks");
  const message = node("p", "field-help"), entries = node("ul", "ifl-list github-check-list"), link = node("a", "quiet-button", "Open checks on GitHub");
  message.setAttribute("role", "status");
  link.hidden = true; link.target = "_blank"; link.rel = "noopener noreferrer";
  const refresh = button("Refresh checks", () => void load(), "text-button");
  header.append(title, refresh); section.append(header, message, entries, link); detail.append(section);

  async function load() {
    review.checkRequest?.abort();
    const controller = review.checkRequest = new AbortController();
    const live = () => current() && review.checkRequest === controller;
    refresh.disabled = true;
    section.setAttribute("aria-busy", "true");
    message.textContent = "Loading GitHub checks…";
    try {
      const result = await api("coding/runs/" + encodeURIComponent(run.id) + "/checks?revision=" + run.revision, "GET", undefined, { signal: controller.signal, timeout: 30000 });
      if (!live()) return;
      const rows = (result.checks || []).map(check => {
        const row = node("li", "github-check-row");
        row.append(node("strong", "", check.name), node("span", "message-status", githubCheckLabels[check.conclusion || check.status] || "Status unavailable"));
        if (!run.incident && check.canInvestigate) row.append(button("Investigate failed check", async () => {
          if (!current()) return;
          const epoch = state.epoch;
          review.sheet.now();
          await openTaskConversation(run);
          if (state.epoch === epoch && state.activeId === run.conversationId && !state.conversation?.archived && state.codingRuns.some(item => item.id === run.id && item.revision === run.revision)) prepareTaskRecovery(run, false, run.revision, check);
        }, "quiet-button"));
        return row;
      });
      entries.replaceChildren(...rows);
      const reference = "Commit " + result.headSha.slice(0, 12);
      message.textContent = reference + (result.headChanged ? " · The draft has moved to a newer commit." : result.truncated ? " · Showing the first 100 checks." : !rows.length ? " · GitHub has not reported any checks yet." : "");
      const href = safeUrl(result.url);
      if (href) { link.href = href; link.hidden = false; }
    } catch (error) {
      if (live() && !error.accountChanged) {
        entries.replaceChildren();
        message.textContent = errorText(error);
      }
    } finally {
      if (live()) { refresh.disabled = false; section.removeAttribute("aria-busy"); }
    }
  }
  if (focusChecks) { title.tabIndex = -1; title.focus(); }
  void load();
}

async function reviewCodingRun(id, { inboxTrigger, focusChecks = false } = {}) {
  const inbox = inboxTrigger ? codingInbox : null;
  const review = { id, inboxTrigger };
  clearTimeout(state.codingReview?.publishTimer);
  state.codingReview = review;
  state.selectedPatch = null;
  $("patches-title").textContent = "Review changes";
  $("close-patches").setAttribute("aria-label", "Close review");
  $("review-toolbar").hidden = false;
  $("back-to-tasks").hidden = !inbox;
  review.sheet = openDialog("patches", inboxTrigger, { onClose: () => {
    review.checkRequest?.abort();
    clearTimeout(review.publishTimer);
    state.codingReview = null;
    $("patch-detail").replaceChildren();
    if (codingInbox === inbox && inbox && state.privateReady) {
      if (inbox.refreshAfterReview) {
        inbox.refreshAfterReview = false;
        loadCodingInbox();
        $("refresh-inbox").focus();
      } else inboxTrigger.focus({ preventScroll: true });
    }
  } });
  const current = () => state.codingReview === review && !review.sheet.closed;
  const detail = $("patch-detail");
  $("patches-list").hidden = true;
  detail.hidden = false;
  detail.replaceChildren();
  feedback("patch-feedback", "Loading changes…");
  try {
    const data = await api("coding/runs/" + encodeURIComponent(id) + "/changes");
    if (!current()) return;
    const run = data.run, files = data.files || [];
    review.run = run;
    review.hasFiles = files.length > 0;
    acceptCodingRun(run);
    const metadata = [run.repository, run.baseBranch, run.baseSha && "Base " + run.baseSha.slice(0, 12), "Revision " + run.revision].filter(Boolean);
    detail.append(node("h3", "", run.prompt?.split("\n")[0].slice(0, 140) || "Coding task"), node("p", "muted", metadata.join(" · ")));
    if (run.summary) detail.append(node("p", "review-summary", run.summary));
    if (run.error?.message && run.error.message !== run.publicationBlocked) detail.append(node("p", "message-error", run.error.message));
    detail.append(node("h4", "", files.length + " changed file" + (files.length === 1 ? "" : "s")));
    for (const file of files) {
      const section = node("details", "patch-file"), output = node("pre", "", "Open to load the diff."); let loaded = false, loading = false;
      section.append(node("summary", "", file.operation + " · " + file.path), output);
      section.addEventListener("toggle", async () => {
        if (!section.open || loaded || loading) return; loading = true; output.textContent = "Loading diff…";
        try {
          const result = await api(codingDiffPath(run, file));
          if (!current() || !section.isConnected) return;
          output.textContent = (result.binary ? "Binary file. A text diff is unavailable." : result.diff || "No text diff was recorded.") + (result.diffTruncated ? "\n\nDiff preview truncated. The complete file is included when you publish the draft pull request." : ""); loaded = true;
        } catch (error) {
          if (!error.accountChanged && current()) {
            if (error.code === "coding_review_changed") {
              review.stale = true;
              updateComposer();
            }
            output.textContent = errorText(error) + (review.stale ? "" : " Close and reopen this file to retry.");
          }
        }
        finally { loading = false; }
      }); detail.append(section);
    }
    detail.append(codingChecks(data.checks || run.checks));
    const link = pullRequestLink(run.pullRequest);
    if (link) { detail.append(link); addDraftChecks(detail, review, run, current, focusChecks); }
    else if (run.publicationBlocked && files.length) detail.append(node("p", "field-help", run.publicationBlocked));
    else if (run.reviewReady && files.length && (!codingActive(run) || Number.isFinite(run.publishRetryAt))) {
      const resuming = run.status === "publishing";
      detail.append(node("p", "field-help", resuming
        ? "You can retry this reviewed revision after the current attempt times out. Refresh the review to check its status."
        : "This creates a draft pull request from the reviewed revision. Deployment happens through the reviewed release process."));
      const publish = button(resuming ? "Retry draft pull request" : "Create draft pull request", e => busy(e.currentTarget, async () => {
        if (!current() || review.stale || !codingCanPublish(run)) return;
        const message = resuming ? "Retry creating the draft pull request for these reviewed changes in " : "Create a new branch and draft pull request for these reviewed changes in ";
        if (!await confirmAction(fw, message + run.repository + "?")) return;
        if (!current() || review.stale || !codingCanPublish(run)) return;
        let result;
        try { result = await api("coding/runs/" + encodeURIComponent(id) + "/publish", "POST", { confirm: true, revision: run.revision }); }
        catch (error) {
          if (!current() || error.accountChanged) return;
          if (["coding_review_changed", "coding_review_unavailable", "coding_publish_pending"].includes(error.code)) review.stale = true;
          throw error;
        }
        if (!current()) return;
        acceptCodingRun(result.run); const published = pullRequestLink(result.pullRequest || result.run?.pullRequest);
        if (published) {
          if (inbox) inbox.refreshAfterReview = true;
          publish.replaceWith(published);
          addDraftChecks(detail, review, result.run, current);
          published.focus();
          feedback("patch-feedback", "Draft pull request created.");
        } else {
          review.stale = true;
          feedback("patch-feedback", "Publication is being checked. Refresh the review for its result.");
        }
      }, "patch-feedback"), "primary-button");
      publish.id = "publish-coding";
      detail.append(publish);
      if (resuming && run.publishRetryAt > Date.now()) {
        review.publishTimer = setTimeout(() => { if (current()) updateComposer(); }, run.publishRetryAt - Date.now());
      }
      if (!state.health?.github?.connected) detail.append(node("p", "field-help", "Connect GitHub in Settings to publish."));
    }
    feedback("patch-feedback", "");
    updateComposer();
  } catch (error) { if (!error.accountChanged && current()) feedback("patch-feedback", errorText(error), true); }
}
function scheduleDescription(task) {
  if (task.schedule_kind === "interval") return "Every " + (task.interval_minutes / 60) + " hours";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], selected = Array.isArray(task.weekdays) ? task.weekdays : [];
  return (task.schedule_kind === "weekly" ? selected.map(day => days[day]).join(", ") || "Weekly" : "Daily") + " at " + (task.local_time || "08:00") + " · " + (task.timezone || "UTC");
}
async function loadSchedules() {
  const data = await api("tasks"); state.tasks = data.tasks || []; if (state.health) state.health.scheduling = { ...state.health.scheduling, available: !!data.autonomous }; renderHealth();
  const list = $("schedules-list"); list.replaceChildren();
  for (const task of state.tasks) {
    const card = node("article", "record-card"); card.append(node("h3", "", task.title || task.prompt?.slice(0, 80) || "Scheduled task"), node("p", "", scheduleDescription(task)), node("p", "", (task.enabled ? "Enabled" : "Paused") + (task.next_run ? " · Next: " + timestamp(task.next_run) : "") + (task.last_status ? " · Last: " + task.last_status : "")));
    const unavailable=task.conversation_id===null || task.conversationArchived;
    if(unavailable)card.append(node("p","field-help",task.conversationArchived ? "Restore the conversation to run this task." : "Its conversation was deleted. Create a new schedule to run this work again."));
    const actions = node("div", "button-row"); actions.append(button("Edit", () => editSchedule(task)));
    const toggle = button(task.enabled ? "Pause" : "Enable", e => busy(e.currentTarget, async () => { if (!task.enabled && !await confirmAction(fw, "Enable recurring API usage for this task? It will use your saved model and connection.")) return; await api("tasks", "PATCH", { id: task.id, enabled: !task.enabled, confirm: true }); await loadSchedules(); })); toggle.disabled = !task.enabled && (!data.autonomous || unavailable); actions.append(toggle);
    const runOnce=button("Run once", e => busy(e.currentTarget, async () => { if (!await confirmAction(fw, "Run this task now using your saved connection and daily allowance?")) return; await api("tasks/" + encodeURIComponent(task.id) + "/run", "POST", { requestId: uuid(), confirm: true }); await loadSchedules(); await showRuns(task); toast("Task run finished. See its result below."); }));
    runOnce.disabled=!!unavailable;
    actions.append(runOnce,button("Run history", () => showRuns(task))); card.append(actions); list.append(card);
  }
  if (!list.children.length) list.append(node("p", "muted empty-small", "No scheduled tasks yet."));
}
function scheduleFields() { const kind = $("schedule-kind").value, mode = $("schedule-mode").value; $("schedule-time-label").hidden = kind === "interval"; $("schedule-interval-label").hidden = kind !== "interval"; $("schedule-weekdays").hidden = kind !== "weekly"; $("schedule-repository-label").hidden = mode !== "developer"; $("schedule-context-section").hidden = mode !== "developer"; $("schedule-fitness-control").hidden = mode !== "fitness"; if (mode !== "fitness") $("schedule-fitness-consent").checked = false; $("schedule-use-context").disabled = !state.context.some(c => c.repository === $("schedule-repository").value); renderScheduleContext(); }
function renderScheduleContext() { const target = $("schedule-context"); target.replaceChildren(); for (const [i, item] of state.scheduleContext.entries()) { const chip = node("div", "context-chip"); const label = item.path || item.title || (item.kind === "pull" ? "PR #" + item.number : "Job " + item.id); chip.append(node("span", "", label), button("×", () => { state.scheduleContext.splice(i, 1); renderScheduleContext(); })); chip.lastChild.setAttribute("aria-label", "Remove " + label + " from schedule"); target.append(chip); } if (!state.scheduleContext.length) target.append(node("p", "field-help", "No repository context attached. You can reuse sources selected in your conversation.")); }
function editSchedule(task) {
  $("schedule-form").hidden = false; $("schedule-form-title").textContent = task ? "Edit scheduled task" : "New scheduled task"; $("schedule-id").value = task?.id || ""; $("schedule-title").value = task?.title || ""; $("schedule-prompt").value = task?.prompt || $("prompt").value || ""; $("schedule-mode").value = task?.mode || turnIntent().mode; $("schedule-kind").value = task?.schedule_kind || "daily"; $("schedule-time").value = task?.local_time || "08:00"; $("schedule-interval").value = (task?.interval_minutes || 1440) / 60; $("schedule-timezone").value = task?.timezone || state.settings?.timezone || "Europe/London";
  const repository = task?.repository || $("repository").value || ""; if (repository && ![...$("schedule-repository").options].some(o => o.value === repository)) { const option = node("option", "", repository); option.value = repository; $("schedule-repository").append(option); } $("schedule-repository").value = repository;
  $("schedule-fitness-consent").checked = task?.mode === "fitness" && !!task?.includeFitness; state.scheduleContext = Array.isArray(task?.context) ? task.context.map(contextDescriptor) : [];
  $("schedule-mode").disabled = !!task; $("schedule-repository").disabled = !!task;
  for (const box of all('input[name="weekday"]')) box.checked = (task?.weekdays || [1]).includes(Number(box.value)); feedback("schedule-feedback", ""); scheduleFields(); $("schedule-form").scrollIntoView({ block: "start", behavior: "smooth" });
}
async function saveSchedule(event) {
  event.preventDefault(); const control = $("schedule-form").querySelector('button[type="submit"]');
  await busy(control, async () => {
    const id = $("schedule-id").value, existing = state.tasks.find(t => t.id === id), kind = $("schedule-kind").value;
    const body = { title: $("schedule-title").value.trim(), prompt: $("schedule-prompt").value.trim(), mode: $("schedule-mode").value, repository: $("schedule-mode").value === "developer" ? $("schedule-repository").value || null : null, includeFitness: $("schedule-mode").value === "fitness" && $("schedule-fitness-consent").checked, context: $("schedule-mode").value === "developer" ? state.scheduleContext.filter(c => c.repository === $("schedule-repository").value).map(contextDescriptor) : [], schedule_kind: kind, timezone: $("schedule-timezone").value.trim(), ...(kind === "interval" ? { interval_minutes: Number($("schedule-interval").value) * 60 } : { local_time: $("schedule-time").value }), ...(kind === "weekly" ? { weekdays: [...all('input[name="weekday"]:checked')].map(el => Number(el.value)) } : {}) };
    if (kind === "weekly" && !body.weekdays.length) throw Error("Choose at least one weekday.");
    if (existing?.enabled && !await confirmAction(fw, "Apply these changes to the active recurring task?")) return;
    await api("tasks", id ? "PATCH" : "POST", id ? { ...body, id, enabled: !!existing?.enabled, confirm: !!existing?.enabled } : body); $("schedule-form").hidden = true; await loadSchedules(); toast(id ? "Task updated." : "Task saved paused.");
  }, "schedule-feedback");
}
async function showRuns(task) {
  try { const data = await api("tasks/" + encodeURIComponent(task.id) + "/runs"), section = $("schedule-runs"), list = $("schedule-runs-list"); section.hidden = false; $("schedule-runs-title").textContent = "Run history · " + (task.title || "Task"); list.replaceChildren(); for (const run of data.runs || []) { const card = node("article", "record-card"); card.append(node("h4", "", run.status + " · " + timestamp(run.started_at || run.created_at))); if (run.error_code) card.append(node("p", "", String(run.error_code).replaceAll("_", " "))); if (run.result) { const content = node("div", "run-content message-content"); renderAnswer(content, run.result, run.sources); card.append(content, sourceList(run.sources)); } if (run.request_id) card.append(node("p", "context-note", "Reference: " + run.request_id)); list.append(card); } if (!list.children.length) list.append(node("p", "muted empty-small", "This task has not run yet.")); section.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (error) { toast(errorText(error)); }
}
async function bootstrap() {
  const epoch = state.epoch;
  $("session-notice").textContent = "Checking your session…"; root.classList.add("session-check");
  try {
    const [health, storage] = await Promise.all([refreshHealth(), routingPreferences]);
    if (disposed || state.epoch !== epoch) return;
    if (!modeChosen) chatMode = storage?.savedChatMode() || "auto";
    const prefs = storage?.preferences();
    localEnabled = !!prefs?.enabled;
    lookupEnabled = localEnabled && prefs.lookups;
    const saved = localEnabled && await localResume.read(state.owner);
    if (disposed || state.epoch !== epoch) return;
    if (!localEnabled) forgetCheckpoint();
    if (saved) {
      const target = fw ? route?.arg : new URL(location.href).searchParams.get("conversation");
      if (target && target !== saved.thread) forgetCheckpoint();
      else { restored = saved; recoverLocal(); }
    }
    window.dispatchEvent(new Event("hive-local-authorised"));
    if (!health.storage?.ready) {
      state.privateReady = true; void refreshWriting(); fw?.workspace?.changed(); root.classList.remove("session-check"); renderMessages(); updateComposer();
      if (!fw) reopenEditor();
      if (!fw && location.hash === "#ride-watch") await openRideWatch();
      if (!fw && location.hash === "#follow-through") await openFollowThrough();
      return;
    }
    const history = loadThreads();
    void Promise.allSettled([loadSettings(), loadRepositories(), loadEnvironments()]).then(results => {
      if (disposed || epoch !== state.epoch) return;
      const failed = results.find(result => result.status === "rejected" && !result.reason.accountChanged);
      if (failed) toast(errorText(failed.reason));
    });
    state.privateReady = true; void refreshWriting(); fw?.workspace?.changed(); root.classList.remove("session-check"); renderHealth();
    const id = fw ? null : new URL(location.href).searchParams.get("conversation"); if (id) await selectConversation(id); else renderMessages();
    const run = !fw && health.runs?.ready && runFromReference(/^#runs=(.*)$/.exec(location.hash)?.[1]);
    if (run) openRunTimeline(run);
    if (!fw && location.hash === "#ride-watch") await openRideWatch();
    if (!fw && location.hash === "#follow-through") await openFollowThrough();
    if (!fw) reopenEditor();
    await history;
  } catch (error) { if (!error.accountChanged) { $("session-notice").textContent = errorText(error); const retry = button("Try again", () => bootstrap()); $("session-notice").append(node("br"), retry); } }
}
async function verifyVisibleSession() {
  if (!visible() || state.checking) return;
  if (!state.privateReady) { root.classList.add("session-check"); $("session-notice").textContent = "Checking your session…"; }
  state.checking = (async () => {
    try {
      await (fw ? api("session", "GET", undefined, { timeout: 15000 }) : refreshHealth());
      root.classList.remove("session-degraded");
      if (state.privateReady && state.owner) { root.classList.remove("session-check"); reopenEditor(); void loadRunTimeline(); void refreshThreadView(); if (!state.codingObserver && !threadSelection) await observeCodingRuns(); }
      else if (state.owner) await bootstrap();
    } catch (error) {
      if (!error.accountChanged) {
        $("session-notice").textContent = "Connection interrupted. Your draft is kept here. " + errorText(error);
        root.classList.add("session-degraded");
        if (state.privateReady) root.classList.remove("session-check");
      }
    } finally { state.checking = null; }
  })();
  await state.checking;
}
function init() {
  sheets = fw ? nativeSheets(fw) : createSheets();
  const mobile = matchMedia(mobileQuery);
  placeSidebar(mobile.matches);
  listen(root, "click", event => {
    if (event.target.closest?.("[data-history]")) return navigation(true, { search: false });
    if (!event.target.closest?.(".history-toggle") || drawerLayout()) return;
    const atLatest = isAtLatest($("messages"));
    historyCollapsed = !historyCollapsed;
    syncHistory();
    resizePrompt();
    if (atLatest) jumpToLatest();
    else updateLatestControl();
  });
  listen(mobile, "change", event => { placeSidebar(event.matches); resizePrompt(); });
  $("navigation-toggle").addEventListener("click", () => navigation(true));
  listen(window.visualViewport, "resize", fitComposerViewport);
  listen(window.visualViewport, "scroll", fitComposerViewport);
  listen(window, "resize", fitComposerViewport);
  $("prompt").addEventListener("focus", fitComposerViewport);
  $("prompt").addEventListener("blur", fitComposerViewport);
  $("conversation-context-consent").addEventListener("change", () => { saveDraft(); updateComposer(); });
  for (const el of all("[data-open]")) el.addEventListener("click", () => showPanel(el.dataset.open, el));
  $("refresh-runs").addEventListener("click", loadRecentRuns);
  $("background-answer").addEventListener("click", event => queueBackgroundAnswer(event.currentTarget));
  $("parallel-research").addEventListener("click", event => queueBackgroundAnswer(event.currentTarget, "parallel_research"));
  $("run-refresh").addEventListener("click", loadRunTimeline);
  $("run-more").addEventListener("click", loadRunTimeline);
  $("run-stop").addEventListener("click", event => changeRun(event, "stop"));
  $("run-resume").addEventListener("click", event => changeRun(event, "resume"));
  $("run-open-result").addEventListener("click", event => {
    if (runTimeline?.run) void openRunResult(runTimeline.run, event.currentTarget);
  });
  $("run-prepare-draft").addEventListener("click", event => previewRunDraft(event.currentTarget));
  $("run-draft-target").addEventListener("change", renderRunDraft);
  $("run-draft-open").addEventListener("click", event => openPreparedDraft(event.currentTarget));
  $("run-copy-link").addEventListener("click", async () => {
    if (!runTimeline?.reference) return;
    try {
      await navigator.clipboard.writeText(new URL("/hive/#" + (fw ? "tasks" : "runs") + "=" + runTimeline.reference, location.origin).href);
      toast("Run link copied.");
    } catch { toast("Hive could not copy the run link."); }
  });
  $("inbox-filter").addEventListener("change", () => loadCodingInbox());
  for (const control of all("[data-inbox-filter]")) control.addEventListener("click", () => {
    if ($("inbox-filter").value === control.dataset.inboxFilter) return;
    $("inbox-filter").value = control.dataset.inboxFilter; loadCodingInbox();
  });
  $("refresh-inbox").addEventListener("click", () => loadCodingInbox());
  $("more-inbox").addEventListener("click", () => loadCodingInbox({ more: true }));
  $("back-to-tasks").addEventListener("click", () => state.codingReview?.sheet.now());
  $("refresh-review").addEventListener("click", () => {
    const review = state.codingReview;
    if (review) reviewCodingRun(review.id, { inboxTrigger: review.inboxTrigger });
  });
  $("new-chat").addEventListener("click", () => newConversation());
  for (const event of ["input","compositionstart","compositionend"]) $("conversation-search").addEventListener(event, filterThreads);
  $("show-archived").addEventListener("change", loadThreads);
  $("clear-conversation-search").addEventListener("click", () => {
    $("conversation-search").value = ""; filterThreads(); $("conversation-search").focus();
  });
  listen($("messages"), "scroll", updateLatestControl, { passive: true });
  $("jump-to-latest").addEventListener("click", () => jumpToLatest({ focus: true }));
  $("load-older-messages").addEventListener("click", e => loadOlderMessages(e.currentTarget));
  $("repository").addEventListener("change", () => {
    feedback("coding-feedback", "");
    state.context = []; state.environmentId = ""; state.codingContinuation = null; state.codingRestart = null;
    renderContextChips(); fillEnvironmentChoices(); updateComposer(); saveDraft();
    if (repositoryReview) void resolveReviewRepository(repositoryReview);
  });
  $("prompt").addEventListener("focus", () => {
    if (state.privateReady && localEnabled && chatMode === "local") localResume.prepare();
  });
  $("prompt").addEventListener("input", () => {
    $("fitness-consent").checked = false;
    saveDraft(); checkpointDraft(); resizePrompt(); updateComposer();
  });
  $("prompt").addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && !event.shiftKey && (event.ctrlKey || event.metaKey || !matchMedia("(pointer:coarse)").matches)) { event.preventDefault(); if (!$("send").disabled) $("composer").requestSubmit(); } });
  $("composer").addEventListener("submit", event => sendMessage(event)); $("stop-response").addEventListener("click", stopResponse);
  $("upgrade-storage").addEventListener("click", e => busy(e.currentTarget, async () => { await api("setup", "POST", { confirm: true }); await bootstrap(); toast("Workspace storage is ready."); }));
  $("provider-model").addEventListener("change", () => { $("custom-model-label").hidden = $("provider-model").value !== "custom"; updateModelHelp(); }); $("provider-custom-model").addEventListener("input", updateModelHelp);
  $("provider-form").addEventListener("submit", event => { event.preventDefault(); const key = $("provider-key").value.trim(), model = currentModel(); if (!key && !state.health?.provider?.keySaved) return feedback("provider-feedback", "Enter the OpenAI key to save this connection.", true); if (!model) return feedback("provider-feedback", "Choose a model or enter a model ID.", true); $("provider-key").value = ""; busy($("save-provider"), async () => { await api("provider", "POST", { ...(key ? { key } : {}), model }); feedback("provider-feedback", key ? "Key saved. Use the short test to verify an actual response." : "Model saved. Test a short response with this model."); await refreshHealth(); const result = await api("models"); fillModels(result.models, result.selected || model); }, "provider-feedback"); });
  $("load-models").addEventListener("click", e => busy(e.currentTarget, async () => { const result = await api("models"); fillModels(result.models, result.selected); feedback("provider-feedback", "Available models refreshed."); }, "provider-feedback"));
  $("test-provider").addEventListener("click", e => busy(e.currentTarget, async () => { feedback("provider-feedback", "Testing a short response…"); await api("provider/test", "POST", { research: $("test-research").checked, requestId: uuid() }); await refreshHealth(); feedback("provider-feedback", "The connection produced a response successfully."); }, "provider-feedback"));
  $("remove-provider").addEventListener("click", e => busy(e.currentTarget, async () => { if (!await confirmAction(fw, "Remove your saved OpenAI connection? Scheduled work using it will no longer be able to run.")) return; await api("provider", "DELETE"); await refreshHealth(); feedback("provider-feedback", "Saved key removed."); }, "provider-feedback"));
  $("github-form").addEventListener("submit", event => { event.preventDefault(); const token = $("github-token").value.trim(); $("github-token").value = ""; if (!token) return feedback("github-feedback", "Enter a GitHub token.", true); busy($("github-form").querySelector('button[type="submit"]'), async () => { await api("github", "POST", { token }); await refreshHealth(); await loadRepositories(); feedback("github-feedback", "GitHub connection saved."); }, "github-feedback"); });
  $("remove-github").addEventListener("click", e => busy(e.currentTarget, async () => { if (!await confirmAction(fw, "Remove your saved GitHub connection?")) return; await api("github", "DELETE"); await refreshHealth(); await loadRepositories(); feedback("github-feedback", "GitHub connection removed."); }, "github-feedback"));
  $("preferences-form").addEventListener("input",event=>{
    const key=preferenceFields[event.target.id];
    if(key){changedPreferences.add(key);dirtyForms.add("preferences-form");}
  });
  $("preferences-form").addEventListener("submit",event=>{
    event.preventDefault();
    savePreferences(event.currentTarget.querySelector('button[type="submit"]'));
  });
  $("clear-memory").addEventListener("click",event=>savePreferences(event.currentTarget,true));
  $("rename-conversation").addEventListener("click", e => busy(e.currentTarget, async () => { const id = state.activeId; if (!id) return; const title = await promptValue(fw, "Conversation title", state.conversation.title); if (!title?.trim()) return; await api("conversations/" + encodeURIComponent(id), "PATCH", { title: title.trim() }); await selectConversation(id); await loadThreads(); }));
  $("archive-conversation").addEventListener("click", e => busy(e.currentTarget, async () => { const id = state.activeId; if (!id) return; await api("conversations/" + encodeURIComponent(id), "PATCH", { archived: !state.conversation.archived }); newConversation(); await loadThreads(); }));
  $("delete-conversation").addEventListener("click", e => busy(e.currentTarget, async () => { const id = state.activeId; if (!id || !await confirmAction(fw, "Delete this conversation and its saved messages?")) return; if (state.stream?.conversationId === id) await stopResponse(); await api("conversations/" + encodeURIComponent(id), "DELETE"); state.drafts.delete(id); newConversation(); await loadThreads(); }));
  $("export-conversation").addEventListener("click", e => busy(e.currentTarget, () => download("conversations/" + encodeURIComponent(state.activeId) + "/export", titleFilename(state.conversation.title))));
  $("summarize-conversation").addEventListener("click", e => busy(e.currentTarget, async () => { const id = state.activeId; if (!id) return; const result = await api("conversations/" + encodeURIComponent(id) + "/summary", "POST", { requestId: uuid() }); if (state.activeId === id) await selectConversation(id); const count = Number.isInteger(result.summarizedTurns) ? "Summarized " + result.summarizedTurns + " earlier turn" + (result.summarizedTurns === 1 ? "." : "s.") : "Earlier context summarized."; toast(count + (result.hasMore ? " More remains; summarize again when ready." : " The full conversation is retained.")); }));
  $("attach-context").addEventListener("click", event => {
    const repository = currentRepository();
    if (repository !== $("repository").value) {
      state.context = []; setRepository(repository); renderContextChips(); saveDraft();
    }
    const top = sheets.top();
    if (top?.el.id === "task-options-dialog") top.now();
    openDialog("context", event.currentTarget);
    $("context-search").value = "";
    loadContextSources();
  }); $("context-refresh").addEventListener("click", loadContextSources); $("context-kind").addEventListener("change", () => { $("context-ref-label").hidden = $("context-kind").value !== "file"; loadContextSources(); }); $("context-search").addEventListener("input", renderContextSources); $("context-attach").addEventListener("click", e => attachSelectedContext(e.currentTarget));
  $("answer-in-chat").addEventListener("click", () => {
    state.codingContinuation = null;
    state.codingRestart = null;
    if (sheets.top()?.el.id === "task-options-dialog") sheets.top().now();
    void sendMessage(null, { discuss: true });
  });
  $("fitness-consent").addEventListener("change", saveDraft);
  $("coding-environment").addEventListener("change", () => { state.codingContinuation = null; state.codingRestart = null; state.environmentId = $("coding-environment").value; saveDraft(); updateComposer(); });
  $("new-environment").addEventListener("click", () => editEnvironment()); $("create-first-environment").addEventListener("click", () => editEnvironment());
  $("cancel-environment-edit").addEventListener("click", closeEnvironmentEditor); $("environment-form").addEventListener("submit", saveEnvironment);
  for (const event of ["input", "change"]) $("environment-form").addEventListener(event, () => { state.environmentEditorVersion++; });
  $("use-environment").addEventListener("click", () => { const environment = state.environments.find(item => item.id === $("environment-id").value); if (environment) useEnvironment(environment); });
  $("duplicate-environment").addEventListener("click", () => {
    const environment = state.environments.find(item => item.id === $("environment-id").value);
    if (environment) duplicateEnvironment(environment);
  });
  $("archive-environment").addEventListener("click", event => {
    const environment = state.environments.find(item => item.id === $("environment-id").value);
    if (environment) archiveEnvironment(environment, event.currentTarget);
  });
  $("upgrade-environments").addEventListener("click", event => busy(event.currentTarget, async () => { await api("setup", "POST", { confirm: true }); await refreshHealth(); await loadEnvironments(); toast("Cloud environments are ready."); }, "environments-feedback"));
  $("start-coding").addEventListener("click", startCodingTask); $("clear-coding-continuation").addEventListener("click", () => { state.codingContinuation = null; state.codingRestart = null; fillEnvironmentChoices(); updateComposer(); }); $("new-schedule").addEventListener("click", () => editSchedule()); $("schedule-kind").addEventListener("change", scheduleFields); $("schedule-mode").addEventListener("change", scheduleFields); $("schedule-form").addEventListener("submit", saveSchedule); $("cancel-schedule-edit").addEventListener("click", () => { dirtyForms.delete("schedule-form"); $("schedule-form").hidden = true; });
  $("schedule-repository").addEventListener("change", () => { state.scheduleContext = []; scheduleFields(); }); $("schedule-use-context").addEventListener("click", () => { state.scheduleContext = state.context.filter(c => c.repository === $("schedule-repository").value).map(contextDescriptor); renderScheduleContext(); });
  $("stop-schedules").addEventListener("click", e => busy(e.currentTarget, async () => { if (!await confirmAction(fw, "Pause all your scheduled tasks?")) return; await api("stop", "POST", {}); await loadSchedules(); toast("All scheduled tasks paused."); }));
  let zones = ["Europe/London", "UTC"]; try { if (Intl.supportedValuesOf) zones = ["UTC", ...Intl.supportedValuesOf("timeZone")]; } catch {} for (const zone of zones) { const option = node("option"); option.value = zone; $("timezones").append(option); }
  listen(document, "visibilitychange", () => { if (document.visibilityState === "hidden") { stopPrivateWork(); activeLookup?.abort(); weatherLocationRequest?.controller.abort(); detachCodingObserver(); pauseRunTimeline(); pauseThreadUpdates(); if (!fw) root.classList.add("session-check"); } else verifyVisibleSession(); });
  listen(window, "focus", verifyVisibleSession); listen(window, "pagehide", () => { activeLookup?.abort(); weatherLocationRequest?.controller.abort(); detachCodingObserver(); pauseRunTimeline(); pauseThreadUpdates(); $("provider-key").value = ""; $("github-token").value = ""; if (!fw) root.classList.add("session-check"); }); listen(window, "pageshow", event => { if (event.persisted) verifyVisibleSession(); });
  for (const name of ["environment-form", "schedule-form"]) listen($(name), "input", () => { dirtyForms.add(name); });
  return bootstrap();
}
function updateNativeHeader() {
  if (!fw || disposed || !shown) return;
  fw.header.set({ title: "Hive", compactTitle: "Hive", line: "", sections: false, crumb: { text: "InFlite", app: "hive" },
    acts: [
      { icon: "search", scope: "app", label: "Find a conversation", run: () => { sheets.closeAll(); navigation(true); } },
      { icon: "plus", label: "New conversation", run: () => newConversation() },
      { icon: "more", label: "Hive tools", run: () => showPanel("workspace") },
    ],
  });
}
function hasDraft() {
  return !!editorDraft || dirtyForms.size > 0 || !!$("prompt")?.value.trim() || !!$("provider-key")?.value || !!$("github-token")?.value || [...state.drafts.values()].some(draft => draft.prompt?.trim());
}
function isBusy() { return !disposed && (hasDraft() || !!localRun || !!localResume.pending || !!state.stream || state.dispatching || state.codingDispatching || state.contextPending || all(".busy-label").length > 0); }
const fileMetadata = (value, kind) => ({
  id: "hive:" + kind + ":" + value.id, app: "hive", name: titleFilename(value.title),
  mime: "text/markdown", category: "document", objectId: kind + ":" + value.id,
  intent: "open", downloadIntent: "download", modifiedAt: Number(value.updated_at || value.created_at) || 0,
});
function workspaceFiles() { return [...state.conversations.map(value => fileMetadata(value, "conversation")), ...state.briefs.map(value => fileMetadata(value, "brief"))]; }
async function workspaceRun(intent, object, lease = {}) {
  const current = () => !disposed && !lease.signal?.aborted && (!lease.current || lease.current());
  if (!current() || !fw?.workspace?.active()) return { ok: false };
  if (intent === "handoff") return receiveHandoff(object, lease);
  await ready; if (!current()) return { ok: false };
  if (intent === "new") { newConversation(); return { ok: true }; }
  if (["tasks", "environments", "briefs", "settings", "local"].includes(intent)) { await showPanel(intent === "tasks" ? "inbox" : intent); return { ok: true }; }
  if (!["open", "download"].includes(intent) || typeof object !== "string") return { ok: false };
  const match = /^(conversation|brief):(.+)$/.exec(object);
  if (!match) return { ok: false };
  const [, kind, id] = match;
  const valid = /^[A-Za-z0-9_-]{1,40}$/.test(id) || kind === "conversation" && /^legacy-(?:[a-f0-9]{2}){1,60}-(?:research|developer|personal|fitness|tasks)$/.test(id);
  if (!valid) return { ok: false };
  if (intent === "download") { await download((kind === "brief" ? "briefs/" : "conversations/") + encodeURIComponent(id) + "/export", "hive-" + kind + ".md",lease); return { ok: true }; }
  fw.nav.go(fw.nav.href(kind === "brief" ? "briefs" : "conversations", id)); return { ok: true };
}
const ready = init();
function attachWorkspace() {
  if (disposed || !fw?.workspace || providerOff) return;
  providerOff = fw.workspace.provide({
  snapshot: () => ({ status: state.privateReady ? "ready" : "loading", availability: { local: state.privateReady && localEnabled && chatMode === "local", draft: hasDraft(), saving: !!localRun || !!state.stream || state.dispatching || state.codingDispatching, pending: 0 },
    actions: [{ id: "new", label: "New conversation", enabled: state.privateReady }, { id: "local", label: "Hive Local", enabled: state.privateReady }, { id: "tasks", label: "Coding tasks", enabled: state.privateReady }, { id: "environments", label: "Cloud environments", enabled: state.privateReady }], files: workspaceFiles() }),
  run: workspaceRun,
  search: async (query, lease = {}) => ({ status: disposed || lease.signal?.aborted ? "error" : "ready", entries: disposed || lease.signal?.aborted ? [] : state.conversations.filter(value => String(value.title).toLowerCase().includes(String(query).toLowerCase())).slice(0, 8).map(value => ({ title: value.title, sub: modeNames[value.mode] || "Hive", path: fw.nav.href("conversations", value.id) })) }),
  files: async ({ query = "", current = () => true } = {}) => ({ status: !disposed && current() ? "ready" : "error", files: !disposed && current() ? workspaceFiles().filter(value => value.name.toLowerCase().includes(query.toLowerCase())) : [], more: false }),
  });
}
attachWorkspace();
function unmount() {
  if (disposed) return;
  clearNativeKeyboard();
  clearTimeout(threadSearchTimer);
  shown = false; ++routeEpoch; disposed = true; ++state.epoch; cancelAnimationFrame(paintFrame); paintFrame = 0; queuedMessage = null;
  clearLocalTurns();
  lifetime.abort(); weatherLocationRequest?.controller.abort(); detachCodingObserver(); clearThreadView(); state.stream?.controller.abort(); state.stream = null;
  for (const controller of state.controllers) controller.abort(); state.controllers.clear();
  sheets?.closeAll(); activeToast?.close(); providerOff?.(); providerOff = null;
  answerSubmission = null;
  state.drafts.clear(); dirtyForms.clear(); changedPreferences.clear(); threadSearch=null; state.settings=null; state.messages = []; state.conversations = []; state.workspaceContext = []; state.briefs = []; state.owner = null;
  for (const input of all("input, textarea")) input.value = "";
  root.replaceChildren(); root.classList.remove("hive-app", "hive-native", "session-check", "session-degraded");
}
listen(fw?.signal, "abort", unmount, { once: true });
return {
  ready,
  async show(nextRoute = {}) {
    if (disposed) return;
    const generation = ++routeEpoch; shown = true; route = nextRoute; updateNativeHeader(); fw?.fill(true);
    await ready; if (disposed || generation !== routeEpoch) return;
    if (fw && !navigationSheet) placeSidebar();
    routing = true;
    try {
      const key = nextRoute.key || nextRoute.section || "conversations", id = nextRoute.arg;
      if(key.startsWith("routine-") && Object.hasOwn(workflows,key.slice(8))) {
        const kind=key.slice(8);
        // Opening a push offers a named review. Never execute app lookups from a URL.
        if(!$("prompt").value.trim() && !localRun && !state.stream) {
          chooseChatMode("local");
          $("prompt").value="Run "+workflows[kind].title.toLowerCase();
          resizePrompt();updateComposer();
        }
        return;
      }
      if (key === "follow-through") { await openFollowThrough(); return; }
      if (key === "ride-watch") {
        await openRideWatch(); return;
      } else if (key === "conversations") {
        if (id && id !== state.activeId) await selectConversation(id);
        else if (!id && restored) forgetCheckpoint();
        if (generation === routeEpoch) {
          reopenEditor();
          const starter=takeStarter(state.owner);
          if(starter && localEnabled && !$("prompt").value.trim() && !localRun && !state.stream) {
            chooseChatMode("local");
            $("prompt").value=starter;
            resizePrompt();updateComposer();
          }
        }
      } else if (key === "runs") {
        const run = runFromReference(id);
        if (run && state.health?.runs?.ready) openRunTimeline(run);
        else await showPanel("runs");
      }
      else if (key === "tasks") {
        const run = runFromReference(id);
        if (run && state.health?.runs?.ready) { openRunTimeline(run); return; }
        await showPanel("inbox");
        if (id && !run) {
          if (generation !== routeEpoch) return;
          const data = await api("coding/runs/" + encodeURIComponent(id));
          if (generation !== routeEpoch) return;
          if (data.run?.conversationId && data.run.conversationId !== state.activeId) await selectConversation(data.run.conversationId);
          if (generation === routeEpoch) await reviewCodingRun(id);
        }
      } else if (key === "briefs") {
        await showPanel("briefs");
        if (generation === routeEpoch) { if (id) await showBrief(id); else showBriefList(); }
      }
      else if (key === "environments") await showPanel(key);
      else if (key === "settings") await showPanel(key);
      if (generation === routeEpoch) { resizePrompt(); updateComposer(); void refreshThreadView(); if (state.privateReady && !state.codingObserver && !threadSelection) await observeCodingRuns(); }
    } catch (error) { if (!error.accountChanged) toast(errorText(error)); }
    finally { if (generation === routeEpoch) routing = false; }
  },
  hide() { if (disposed) return; stopPrivateWork(); activeLookup?.abort(); weatherLocationRequest?.controller.abort(); clearNativeKeyboard(); shown = false; ++routeEpoch; routing = false; saveDraft(); if (threadSelection) { cancelThreadSelection(); $("conversation-status").replaceChildren(); } detachCodingObserver(); pauseThreadUpdates(); sheets.closeAll(); $("provider-key").value = ""; $("github-token").value = ""; },
  back() { const top = sheets.top(); if (top) { top.now(); return true; } return false; },
  async settingsPanel(host, current = () => true, page = "") {
    await ready; if (disposed || !current()) return;
    if (page === "local") return showPanel("local", null, "", host);
    nativeSettings = { fw: host, current };
    sheets.openEl($("settings-dialog"), { framework: host, onClose: () => { nativeSettings = null; } });
    try { await refreshHealth(); if (!current() || disposed) return; if (state.health?.storage?.ready) await loadSettings(); }
    catch (error) { if (current() && !error.accountChanged) actionableError(error, "provider-feedback"); }
  },
  busy: isBusy,
  async flush() {
    saveDraft();
    await localResume.pending;
    return { lost: hasDraft() || localRun ? 1 : 0 };
  },
  sendable: () => null,
  workspace: attachWorkspace,
  onIntent: workspaceRun,
  unmount,
};
}

if (typeof document !== "undefined") {
  const standalone = () => { if (document.body.classList.contains("hive-app")) createHiveClient(document.body); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", standalone, { once: true }); else standalone();
}
