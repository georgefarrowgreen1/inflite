import { localActionRequest, eventDuration, examples, suggestedApps, writtenDates, names as localAppNames } from "../roof/local-actions.js";
import { planClauses, command as planCommand } from "../roof/local-plan.js";
import { assistant as assistantStep, capabilityRequest, workflows, memoryProposal } from "../roof/local-capabilities.js";
import { takeStarter, intelligenceRequest, deviceBudget, commitments, checkedHighlights, semanticOrder, rankWindows, watchLabels } from "../roof/local-intelligence.js";
/* Hive client. Every message runs on this device. Server ownership is checked on
   every response. Approved preferences and bounded checkpoints are encrypted separately. */
import { localRecovery } from "../roof/local-recovery.js";
import { createSheets } from "../../roof/sheet.js";
import { toast as showToast } from "../../roof/toast.js";
import { nativeSheets, confirmAction, promptValue } from "../roof/native.js";
import { routeLocal, builtIn } from "../roof/local-router.js";
import { appNames, buildGrounding, insightPrompt, conversationRequest, conversationSource, withDialogue, directRead, resultFollowUp, localDataRequest, lookupHint, lookupBody } from "../roof/local-data.js";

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
const state = { owner: null, epoch: 0, controllers: new Set(), health: null, conversations: [], conversation: null, messages: [], messagePage: {}, activeId: null, navigation: 0, drafts: new Map(), privateReady: false, checking: null, briefs: [] };
let sheets, navigationSheet, activeToast;
let keyboardHost;
let restingWidth = document.documentElement.clientWidth;
let restingHeight = document.documentElement.clientHeight;
let briefRequest = null, briefListRequest = null;
let localWriter = null, catalogRevision = 0;
let threadsRequest = null, threadsArchived = null, threadsError = "", threadSelection = null;
let threadListLimit = 50, threadFilter = "", threadCursor = null, threadSearch = null, threadSearchTimer = 0;
let loadingBaseHistory = false, composingHistory = false;
let threadView = null;
const mobileQuery = "(max-width: 720px)";
let providerOff = null, routeSyncSuppressed = 0;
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
          const conversation = await ensureConversation({ prompt, mode: "fitness" }, { signal: ctrl.signal, current });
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
function shortDate(value) { if (!value) return ""; return new Date(Number(value) || value).toLocaleDateString([], { month: "short", day: "numeric" }); }
function recordTime(value) {
  const time = node("time", "record-time"), date = new Date(Number(value) || value);
  if (!value || Number.isNaN(date.getTime())) { time.hidden = true; return time; }
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  time.textContent = date.toLocaleDateString([], { month: "short", day: "numeric", year }) + " · " + date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  time.dateTime = date.toISOString();
  return time;
}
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
  const recover = fw?.confirmIdentity ? button("Confirm identity", async () => {
    if (await fw.confirmIdentity({ reason: "Confirm your InFlite account to update Hive.", expectedOwner: state.owner, signal: lifetime.signal })) {
      feedback(id || "setup-message", "Identity confirmed. Retry your change.");
    }
  }, "identity-recovery") : node("a", "identity-recovery", "Confirm identity in InFlite");
  if (!fw?.confirmIdentity) recover.href = "/#settings=account-confirm";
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
    if (error.code === "identity_confirmation_required" && fw?.confirmIdentity) {
      try {
        const owner = state.owner, epoch = state.epoch;
        const confirmed = await fw.confirmIdentity({ reason: "Confirm your InFlite account to save this Hive change.", expectedOwner: owner, signal: lifetime.signal });
        checkEpoch(epoch);
        if (confirmed && state.owner === owner) return await action();
      } catch (retryError) { if (!retryError.accountChanged) actionableError(retryError, feedbackId); return; }
    }
    actionableError(error, feedbackId);
  } finally { control.disabled = false; control.classList.remove("busy-label"); if (!disposed) updateComposer(); }
}
function clearPrivateState(message = "Your session changed. Checking access…") {
  clearLocalTurns();
  historyOwner = historyStore = savedThreadsOwner = null; savedThreads = [];
  clearTimeout(syncTimer); syncOwner = syncHandle = null;
  localWriter = null;
  ++catalogRevision;
  window.dispatchEvent(new Event("hive-local-revoked"));
  briefListRequest?.abort(); briefListRequest = null; showBriefList();
  threadsRequest?.abort(); threadsRequest = null; threadsArchived = null; threadsError = ""; threadListLimit = 50; threadFilter = ""; threadCursor = null; threadSearch = null; clearTimeout(threadSearchTimer);
  loadingBaseHistory=false; composingHistory=false;
  cancelThreadSelection();
  clearThreadView();
  state.epoch++; state.owner = null; state.health = null; state.conversation = null; state.conversations = []; state.messages = []; state.activeId = null; state.privateReady = false; state.drafts.clear(); state.briefs = []; state.navigation++;
  for (const controller of state.controllers) controller.abort(); state.controllers.clear(); state.messagePage = {};
  for (const id of ["messages", "conversation-list", "briefs-list", "brief-detail"]) $(id)?.replaceChildren();
  for (const id of ["prompt", "conversation-search"]) if ($(id)) $(id).value = "";
  sheets.closeAll();
  activeToast?.close();
  for (const id of ["conversation-status", "toast"]) if ($(id)) $(id).textContent = "";
  $("conversation-menu").hidden = true; $("older-history").hidden = true;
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
function renderHealth() {
  const health = state.health, ready = health?.storage?.ready === true;
  $("setup-banner").hidden = ready; $("upgrade-storage").disabled = !health; $("upgrade-storage").hidden = health?.storage?.code === "storage_missing";
  $("setup-message").textContent = health?.storage?.code === "storage_missing" ? "Connect Hive storage in the deployment settings, then reload this page." : "Prepare storage for conversations and saved work.";
  renderLocalStatus();
  updateComposer();
}
// Hive runs on this device. The header shows whether Hive is on.
function renderLocalStatus() {
  const status = $("connection-status");
  if (!status || !state.health) return;
  const ready = state.health.storage?.ready === true;
  $("connection-label").textContent = !ready ? "Finish setup" : localEnabled ? "On this device" : "Turn on Hive";
  status.dataset.state = ready && localEnabled ? "ready" : "attention";
}
const routingPreferences = import("../roof/local-storage.js").catch(() => null);
let localRun = null, chatEngine = null, photoReader = null, activeLookup = null;
let localEnabled = false, lookupEnabled = false;
const localTurns = [];
const localResume = localRecovery();
// Hive 9.0: conversations kept on this device (roof/local-history.js), encrypted and bound to the account.
// localThread is the conversation the local turns on screen belong to; savedThreads is History's "On this device".
let historyOwner = null, historyStore = null, localThread = null, savedThreads = [], savedThreadsOwner = null;
function deviceHistory() {
  if (!state.owner || !state.privateReady || disposed) return null;
  if (historyOwner !== state.owner) {
    const owner = historyOwner = state.owner, epoch = state.epoch;
    historyStore = import("../roof/local-history.js")
      .then(m => m.localHistory(owner, () => !disposed && state.owner === owner && state.epoch === epoch))
      .catch(() => null);
  }
  return historyStore;
}
async function keepsHistory() { return localEnabled && !!(await routingPreferences)?.preferences().history; }
async function loadSavedThreads() {
  const owner = state.owner;
  try {
    const store = await deviceHistory();
    if (!store) return;
    const rows = await keepsHistory() ? await store.list() : [];
    if (owner !== state.owner || disposed) return;
    savedThreads = rows; savedThreadsOwner = owner;
  } catch {
    if (owner !== state.owner || disposed) return;
    savedThreads = []; savedThreadsOwner = owner;
  }
  renderThreads();
}
// What a turn leaves in History: the question and the reviewed answer, or for an app lookup only which app it
// checked. Drafts, actions and anything unreviewed are never kept.
function historyTurn(t) {
  if (!t.fromComposer || t.replaced || t.input?.action || !["completed","partial","stopped"].includes(t.status)) return null;
  const app = t.input?.app || t.savedApp;
  if (app) return { prompt:t.prompt, app, status:t.status, at:t.at };
  return t.answer ? { prompt:t.prompt, answer:t.answer, status:t.status, at:t.at } : null;
}
async function persistLocal() {
  if (state.activeId || disposed) return;
  const turns = localTurns.map(historyTurn).filter(Boolean);
  if (!turns.length) return;
  try {
    const store = await deviceHistory();
    if (!store || !await keepsHistory() || state.activeId) return;
    const thread = localThread ??= { id:uuid(), created:Date.now() };
    const saved = await store.save({ ...thread, turns });
    if (!saved || disposed) return;
    syncSoon();
    thread.title = saved.title;
    savedThreads = [saved, ...savedThreads.filter(t => t.id !== saved.id)];
    renderThreads();
  } catch {}
}
// Hive 10.1: sync between your devices (roof/local-sync.js, screens in roof/local-sync-ui.js). While sync is on, it
// runs when Hive opens, soon after a change here, and every five minutes while Hive is on screen. It pauses while
// "Keep conversations on this device" is off.
let syncOwner = null, syncHandle = null, syncTimer = 0, syncScreen = null;
function deviceSync() {
  if (!state.owner || !state.privateReady || disposed) return null;
  if (syncOwner !== state.owner) {
    const owner = syncOwner = state.owner, epoch = state.epoch;
    const current = () => !disposed && state.owner === owner && state.epoch === epoch;
    syncHandle = Promise.all([import("../roof/local-sync.js"), import("../roof/local-private.js"), deviceHistory()]).then(([m, p, history]) => {
      if (!history || !current()) return null;
      const memory = p.memoryVault(owner, current);
      return m.syncEngine({ marker: owner, store: m.syncStore(owner),
        request: (path, method, body) => { if (!current()) throw Error("session"); return api(path, method, body); },
        sources: {
          history: { list: () => history.list(), get: id => history.get(id), put: t => history.put(t), remove: id => history.remove(id) },
          memory: { list: () => memory.edit(), put: f => memory.edit({ mutate: rows => [f, ...rows.filter(r => r.id !== f.id)] }), remove: id => memory.edit({ remove: id }) },
        },
        onChange: kinds => {
          if (!current()) return;
          if (kinds.includes("history")) { void loadSavedThreads(); scheduleIndex(5000); }
          if (kinds.includes("memory")) window.dispatchEvent(new Event("hive-memory-synced"));
        } });
    }).catch(() => null);
  }
  return syncHandle;
}
function syncSoon(delay = 3000) { clearTimeout(syncTimer); if (!disposed) syncTimer = setTimeout(runSync, delay); }
async function runSync() {
  clearTimeout(syncTimer);
  if (disposed) return;
  let again = 5 * 60e3;
  try {
    const engine = await deviceSync();
    if (!engine || !await engine.local()) return;
    if (!localEnabled || !await keepsHistory()) { again = 0; return; }
    if (document.visibilityState !== "visible") { again = 60e3; return; }
    const result = await engine.run();
    if (syncScreen && !["key", "type", "recover", "last"].includes(syncScreen.view.state) && !/^(pair|approve)/.test(syncScreen.view.state)) syncScreen.show(result);
  } catch {}
  finally { if (!disposed && again) syncTimer = setTimeout(runSync, again); }
}
function mountSyncScreen(signal, host) {
  const box = $("local-sync");
  if (!box) return;
  import("../roof/local-sync-ui.js").then(({ mountSync }) => {
    if (signal.aborted || disposed) return;
    syncScreen = mountSync(box, { signal,
      engine: () => deviceSync(),
      confirm: message => confirmAction(host, message),
      prompt: (title, value) => promptValue(host, title, value),
      paused: async () => !localEnabled || !await keepsHistory(),
      check: $("local-sync-check"),
      after: () => { void loadSavedThreads(); scheduleIndex(5000); },
      withIdentity: async run => {
        try { return await run(); }
        catch (error) {
          if (error.code !== "identity_confirmation_required" || !fw?.confirmIdentity) throw error;
          const owner = state.owner;
          if (!await fw.confirmIdentity({ reason: "Confirm your InFlite account to change sync.", expectedOwner: owner, signal }) || owner !== state.owner) return null;
          return run();
        }
      } });
    signal.addEventListener("abort", () => { syncScreen = null; }, { once: true });
    void syncScreen.refresh();
  }).catch(() => {});
}
// Hive 9.5: the personal index (roof/local-index.js). Hive builds it a slice at a time while it's open and on screen,
// from Notes, People and Calendar (through the workspace, only the apps you allow) and the conversations in History,
// and reads each line's meaning with Search & highlights. It stops when Hive is hidden or busy and picks up later.
let indexOwner = null, indexHandle = null, indexTimer = 0, indexWork = null;
function deviceIndex() {
  if (!state.owner || !state.privateReady || disposed) return null;
  if (indexOwner !== state.owner) {
    const owner = indexOwner = state.owner, epoch = state.epoch;
    indexHandle = import("../roof/local-index.js")
      .then(m => m.personalIndex(owner, () => !disposed && state.owner === owner && state.epoch === epoch))
      .catch(() => null);
  }
  return indexHandle;
}
async function indexing() {
  const prefs = (await routingPreferences)?.preferences();
  return !!(localEnabled && prefs?.enabled && prefs.index && fw?.workspace?.localTools?.indexSource && fw.workspace.active?.());
}
function scheduleIndex(delay) {
  clearTimeout(indexTimer);
  if (!disposed) indexTimer = setTimeout(buildIndexSlice, delay);
}
async function indexSource(app, cursor, signal) {
  if (app === "history") {
    const store = await deviceHistory();
    if (!store || !await keepsHistory()) return { records: [], cursor: null };
    const { threadOf, indexLimits } = await import("../roof/local-index.js");
    const all = await store.list(), from = Number(cursor) || 0, page = all.slice(from, from + indexLimits.slice);
    const records = [];
    for (const row of page) { signal.throwIfAborted(); const thread = threadOf(await store.get(row.id)); if (thread) records.push(thread); }
    return { records, cursor: from + page.length < all.length ? String(from + page.length) : null };
  }
  // (an app you don't allow Hive to read leaves the index at its next pass)
  if (fw?.localAllowed?.(app) === false) return { records: [], cursor: null };
  return fw.workspace.localTools.indexSource(app, cursor, signal);
}
async function buildIndexSlice() {
  if (indexWork || disposed) return;
  if (localRun || document.visibilityState !== "visible") return scheduleIndex(8000);
  const owner = state.owner;
  const controller = indexWork = new AbortController();
  let next = 0;
  try {
    if (!await indexing()) return;
    const { sharedEmbedder } = await import("../roof/local-tool.js");
    const embedder = sharedEmbedder();
    if (!await embedder.ready()) return;
    const index = await deviceIndex();
    if (!index || controller.signal.aborted || owner !== state.owner) return;
    const step = await index.slice({ readSource: indexSource, embed: (lines, signal) => embedder.vectors(lines, signal), signal: controller.signal });
    // (between slices a pause, so typing and answers stay quick; once built, a check now and then for what changed)
    next = step.done ? 600000 : 700;
    if (step.done || step.app) void showIndexStatus();
  } catch (error) {
    if (!controller.signal.aborted && !["busy", "permission", "unavailable", "changed", "session"].includes(error?.message)) next = 60000;
    else if (!controller.signal.aborted) next = 15000;
  } finally {
    if (indexWork === controller) indexWork = null;
    if (next && !disposed) scheduleIndex(next);
  }
}
function stopIndexing() { clearTimeout(indexTimer); indexWork?.abort(); indexWork = null; }
async function showIndexStatus() {
  if (disposed) return;
  try {
    const info = $("local-index-info");
    if (!info) return;
    const prefs = (await routingPreferences)?.preferences();
    const { sharedEmbedder } = await import("../roof/local-tool.js");
    if (!prefs?.index) { info.textContent = "Off. Search and Hive find things by their words only."; return; }
    if (!await sharedEmbedder().ready()) { info.textContent = "Download Search & highlights to build the index."; return; }
    const status = await (await deviceIndex())?.status();
    if (!status || disposed) return;
    const parts = [["notes","Notes"],["people","People"],["calendar","Calendar"],["history","History"]].filter(([key]) => status.counts[key]).map(([key, name]) => name + " " + status.counts[key]);
    info.textContent = (status.count ? status.count + " items" + (parts.length ? " · " + parts.join(", ") : "") : "Nothing indexed yet") +
      (status.complete ? ". Read and kept on this device, encrypted." : ". Building while Hive is open.");
  } catch {}
}
async function findInIndex(query, signal, limit = 5) {
  const prefs = (await routingPreferences)?.preferences();
  if (!localEnabled || !prefs?.index) throw Error("index-off");
  const [m, { sharedEmbedder }] = await Promise.all([import("../roof/local-index.js"), import("../roof/local-tool.js")]);
  if (!await sharedEmbedder().ready()) throw Error("missing");
  const index = await deviceIndex();
  if (!index) throw Error("unavailable");
  const apps = m.sources.filter(app => app === "history" || fw?.localAllowed?.(app) !== false);
  const [status, rows] = await Promise.all([index.status(), m.findInIndex(index, sharedEmbedder(), query, { apps, limit, signal })]);
  return { rows, count: status.count, complete: status.complete };
}
listen(window, "hive-index-clear", async () => {
  if (!state.owner || disposed) return;
  if (!await confirmAction(fw, "Delete the index kept in this browser for your account? Your notes, people, events and conversations stay.")) return;
  stopIndexing();
  try { await (await deviceIndex())?.clear(); } catch { toast("Couldn’t delete the index on this device."); return; }
  toast("Index on this device deleted. Hive builds it again while it’s open, unless you turn it off.");
  void showIndexStatus();
  scheduleIndex(30000);
});
async function openLocalThread(id) {
  if (localRun || threadSelection || disposed) return;
  let thread = null;
  try { thread = await (await deviceHistory())?.get(id); } catch {}
  if (disposed) return;
  if (!thread) { toast("This conversation can’t be opened on this device."); savedThreads = savedThreads.filter(t => t.id !== id); renderThreads(); return; }
  newConversation();
  localThread = { id:thread.id, title:thread.title, created:thread.created };
  for (const t of thread.turns) localTurns.push({ id:uuid(), prompt:t.prompt, input:{}, fromComposer:true, saved:true, at:t.at,
    status:t.status, canRestoreAnswer:!t.app, savedApp:t.app || "",
    answer:t.app ? "Checked " + (appNames[t.app] || t.app) + " on " + shortDate(t.at) + ". Ask again for the latest." : t.answer });
  setConversationTitle(thread.title, { localOnly: true });
  renderMessages(); renderThreads(); updateComposer();
  if (fw) navigation(false);
}
async function forgetLocalThread(id, title) {
  try { await (await deviceHistory())?.remove(id); } catch { toast("Couldn’t delete this conversation."); return; }
  try { await (await deviceSync())?.deleted("history", id); syncSoon(); } catch {}
  if (disposed) return;
  savedThreads = savedThreads.filter(t => t.id !== id);
  if (localThread?.id === id) localThread = null;
  renderThreads();
  toast("Deleted “" + title + "” from this device.");
}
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
  const draft = value;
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
    $("prompt").value = localDraft;
    saveDraft(); resizePrompt();
  }
}
function reopenEditor() {
  if (editorDraft && !sheets.top() && !disposed && visible()) void showPanel("local");
}
// In the InFlite shell, Suggestions is a header button (it takes the place of
// New conversation while the home screen shows); standalone, it is in the page.
let welcomeShown = false, headerWelcome = false;
const suggestionsToggle = () => fw ? globalThis.document?.querySelector?.('[data-act="sparkle"][aria-label="Suggestions"]') : root.querySelector(".suggestions-toggle");
function expandSuggestions(expand) {
  const more = $("hive-more");
  if (!more) return;
  more.hidden = !expand;
  const toggle = suggestionsToggle();
  toggle?.setAttribute("aria-expanded", String(expand));
  toggle?.setAttribute("aria-controls", "hive-more");
}
function showWelcome(shown) {
  welcomeShown = shown;
  queueMicrotask(() => { if (headerWelcome !== welcomeShown) updateNativeHeader(); });
}
function clearLocalTurns(nextId) {
  stopPrivateWork();
  if (!restored || restored.thread !== nextId) forgetCheckpoint();
  localRun?.abort();
  localRun = activeLookup = null;
  chatEngine?.release();
  photoReader?.release();
  localTurns.length = 0;
  localThread = null;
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
const readsRecords = input => (input.action==="assistant" && !["settings","recall","routines","explain","voice","find"].includes(input.kind)) || reminderEdit(input) || (input.action==="workspace" && ["route","coach","person","free","late"].includes(input.kind)) || ["search","overview","allocation","performance","commitments","reviewMail","ridePlan","related"].includes(input.action);
const isDraft = input => reminderEdit(input) || ["reminder","event","note","mail","command","person","checklist"].includes(input.action);
const listNames = names => names.length < 3 ? names.join(" and ") : names.slice(0,-1).join(", ")+" and "+names.at(-1);
const targetNames = input => listNames((input.apps || [input.app]).map(app=>app==="rides"?"Ride planning":localAppNames[app]));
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
// (the tasks written in your voice: voiceTasks in roof/local-model.js, which loads with the engine)
const voiceTasks=["draft","reply","rewrite","friendly","formal","expand"];
const stopPrivateWork = () => {privateTask?.abort();voiceTask?.abort();};
async function vault(current) {
  const owner=state.owner;
  const {memoryVault}=await import("../roof/local-private.js");
  const inner=memoryVault(owner,()=>owner===state.owner && state.privateReady && localEnabled && current());
  // (a change to your memories goes to your other devices, if sync is on; one you forget is forgotten there too, but
  // never one that ran out or that this browser lost)
  return {edit:async change=>{
    const before=change ? await inner.edit() : null, rows=await inner.edit(change);
    if(change){
      const kept=new Set((rows||[]).map(r=>r.id)), gone=(before||[]).filter(r=>!kept.has(r.id) && r.until>Date.now()).map(r=>r.id);
      if(gone.length) try{const engine=await deviceSync(); for(const id of gone) await engine?.deleted("memory",id);}catch{}
      syncSoon();
    }
    return rows;
  }};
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
  if (!visible() || !state.privateReady || !localEnabled || localRun) return;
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
      if (!visible() || state.owner!==owner || field.value!==before || localRun) return;
      const next=[before,text].filter(Boolean).join(" ");
      if (next.length>4000) return toast("Dictation exceeds the local message limit.");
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
// Hive 9.3: read the text in a photo on this device. The photo is drawn again as a small JPEG (which leaves its
// location and other details behind) and kept only in this page; History never keeps it or the text read from it.
async function choosePhoto(event) {
  if (!visible() || !state.privateReady || !localEnabled || localRun) return;
  const trigger = event.currentTarget;
  try {
    const [{ entry }, { packs }] = await Promise.all([import("../roof/local-storage.js"), import("../roof/local-model.js")]);
    if (!await entry(packs.photos)) {
      toast("Get Photos in Downloads to read photos on this device.");
      return showPanel("local", trigger, "", null, true);
    }
  } catch { return toast("Reconnect and open Hive again."); }
  const picker = $("local-photo-file");
  picker.value = "";
  picker.click();
}
async function readPhoto() {
  const picker = $("local-photo-file"), file = picker.files?.[0];
  picker.value = "";
  if (!file || !visible() || !state.privateReady || !localEnabled || localRun) return;
  let photo;
  try { photo = await (await import("../roof/local-tool.js")).photoJpeg(file); }
  catch { return toast("Hive couldn’t open that photo. Try a JPEG, PNG or HEIC image."); }
  if (!visible() || !localEnabled || localRun) return;
  void sendLocal({ app:"hive", action:"photo", photo }, null, "Read a photo");
}
listen($("local-photo"),"click",choosePhoto);
listen($("local-photo-file"),"change",readPhoto);

// Commentary is optional. The worker has no tool access and its prose is
// never used as a receipt, source for the next answer, or input to a write.
async function explainLocally(grounding,question,signal,current,report) {
  if (!localWriter || !current()) return;
  try {
    const text=insightPrompt(grounding,question);
    if (!text) return;
    const limits=await deviceBudget();
    if (limits.low || !current()) return;
    const {sharedLocalChat}=await import("../roof/local-tool.js");
    if (!localWriter || !current()) return;
    chatEngine??=sharedLocalChat();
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
      if (!localWriter) return {text:"Install Writing in Hive settings for a personalised response."};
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
        index:query=>findInIndex(query,signal),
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
  if (input.action === "photo") {
    const { createLocalReader } = await import("../roof/local-tool.js");
    photoReader ??= createLocalReader();
    const image = input.photo;
    let read;
    try {
      read = await photoReader.run(image, signal, progress => { if (!signal.aborted) { turn.progress = progress; paintLocal(turn); } });
    } catch (error) {
      if (signal.aborted) throw error;
      const { errors } = await import("../roof/local-tool.js").catch(() => ({}));
      return { text:(errors?.[error.message] || "Hive couldn’t read this photo. Free up device memory and try again.") };
    }
    signal.throwIfAborted();
    // The photo stays with this turn only as its small JPEG, for the thumbnail; the input no longer holds it.
    delete input.photo;
    const thumb = new Blob([image], { type:"image/jpeg" });
    if (!read.text) return { text:"I couldn’t find any text in this photo.", extra:{ thumb, photoText:"" } };
    return { text:(read.partial ? "Read the start of the text on this device." : "Read on this device.")+" Check it against your photo and correct anything before you use it.",
      extra:{ thumb, photoText:read.text } };
  }
  if (input.action === "steps") {
    // Hive 9.2: the rules read each clause; only a clause they can't read is offered to Writing, if installed.
    const { planSteps, proposal } = await import("../roof/local-plan.js");
    const typed = localWriter ? async (text, scope) => {
      const { sharedLocalChat } = await import("../roof/local-tool.js");
      chatEngine ??= sharedLocalChat();
      return proposal((await chatEngine.run({ task:"plan", text }, scope)).text);
    } : null;
    const plan = await planSteps(input.text, { typed, signal });
    signal.throwIfAborted();
    const steps = (plan?.steps || []).filter(step => localActionAllowed(step.input));
    if (!steps.length) return {text:"I couldn’t turn that into steps I can check. Try one request at a time."};
    const missed = plan.skipped.length ? " I couldn’t read: “"+plan.skipped.join("”, “")+"”." : "";
    return {text:(steps.length === 1 ? "One step" : steps.length+" steps")+" to review. Nothing is saved until you approve."+missed,
      extra:{steps, skipped:plan.skipped}};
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
      const { sharedLocalChat } = await import("../roof/local-tool.js");
      signal.throwIfAborted();
      chatEngine ??= sharedLocalChat();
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
    if (turn.saving || !current() || localRun || card.getAttribute("aria-busy")==="true") return;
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
    return sendLocal(step,null,label);
  };
  const summary=(label,detail,parent=card)=>{
    const section=node("div","local-summary");
    section.append(node("strong","",label),node("div","local-action-body",detail));
    parent.append(section);
    return section;
  };
  if (input.action === "photo" && extra.thumb instanceof Blob) {
    // Hive 9.3: the text read from a photo is unchecked. It's shown beside the photo to correct; a note or an event
    // is made only from the text as it stands, and only through the usual review card.
    // A data: URL, which the standalone page's image policy allows (blob: it doesn't).
    const figure = node("figure", "local-photo"), image = document.createElement("img");
    image.alt = "The photo you chose"; image.decoding = "async";
    if (extra.thumbUrl) image.src = extra.thumbUrl;
    else {
      const reader = new FileReader();
      reader.onload = () => { if (typeof reader.result === "string" && reader.result.startsWith("data:image/jpeg;base64,")) image.src = extra.thumbUrl = reader.result; };
      reader.readAsDataURL(extra.thumb);
    }
    figure.append(image);
    card.append(figure);
    if (!extra.photoText) return card;
    const id = "photo-text-" + turn.id, label = node("label", "local-photo-label", "Text read from your photo · not checked"), field = document.createElement("textarea");
    label.htmlFor = id; field.id = id; field.className = "local-photo-text"; field.rows = Math.min(10, Math.max(3, extra.photoText.split("\n").length + 1));
    field.maxLength = 4000; field.spellcheck = false;
    field.value = turn.photoEdit ?? extra.photoText;
    const event = node("p", "field-help local-photo-event");
    const controls = node("div", "local-photo-actions");
    const text = () => field.value.trim();
    const eventDraft = () => {
      const lines = text().split("\n").map(line => line.trim()).filter(Boolean);
      if (!lines.length) return null;
      const flat = lines.join(" ").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").slice(0, 600);
      const title = lines[0].replace(/[^\p{L}\p{N} '&,.!?()\-–:]/gu, "").slice(0, 100).trim();
      if (!title) return null;
      const request = planCommand("event", title, writtenDates(flat));
      const draft = request && localActionRequest(request);
      // A time alone (a receipt's) isn't an event: the text must name a day or a date.
      return draft?.action === "event" && draft.day && localActionAllowed(draft) ? draft : null;
    };
    const refresh = () => {
      turn.photoEdit = field.value;
      const draft = eventDraft();
      addEvent.hidden = !draft;
      event.textContent = draft ? "Event: " + draft.title + " · " + (draft.dueAt ? localWhen(draft.dueAt) : "Needs a time on " + draft.day) : "";
    };
    const note = { app:"notes", action:"note" };
    const saveNote = control("Save as note", () => {
      const body = text();
      if (body && localActionAllowed(note)) return next({ ...note, title:"From a photo", body }, "Save text from a photo");
    });
    const addEvent = control("Add event", () => { const draft = eventDraft(); if (draft) return next(draft, "Add event from a photo"); });
    const copy = control("Copy text", async () => {
      try { await navigator.clipboard.writeText(text()); toast("Text copied."); } catch { toast("Select the text to copy it."); }
    });
    saveNote.hidden = !localActionAllowed(note);
    addEvent.hidden = true;
    controls.append(saveNote, addEvent, copy);
    field.addEventListener("input", refresh);
    card.append(label, field, event, controls);
    refresh();
    return card;
  }
  if (input.action === "steps" && Array.isArray(extra.steps)) {
    // Hive 9.2: each step opens as its own draft with the usual checks; Approve all saves each one that's ready, in
    // order, through the same controls, and leaves the rest for you to finish.
    const describe = step => {
      const x = step.input;
      if (x.action === "overview") return "Check " + targetNames(x) + " · " + x.period;
      const when = x.dueAt ? localWhen(x.dueAt) : x.ambiguous ? "Needs am or pm" : x.day ? "Needs a time on " + x.day : x.action === "note" ? "" : "Needs a time";
      return [localAppNames[x.app], (x.title || x.body || "").slice(0, 120), when].filter(Boolean).join(" · ");
    };
    const list = node("ol", "local-steps");
    for (const step of extra.steps) {
      const item = node("li", "local-step");
      item.append(node("span", "", describe(step)), control("Review", () => next(step.input, step.label)));
      list.append(item);
    }
    card.append(list);
    const approve = control("Approve all", async () => {
      let saved = 0, waiting = 0;
      for (const step of extra.steps) {
        if (!current()) break;
        let shown = localTurns.findLast(t => t.input === step.input);
        if (!shown) { await sendLocal(step.input, null, step.label); shown = localTurns.findLast(t => t.input === step.input); }
        if (shown?.committed) { saved++; continue; }
        if (shown?.approve && shown.status === "completed" && !shown.replaced) {
          await shown.approve();
          if (shown.committed) { saved++; continue; }
        }
        if (step.input.action !== "overview") waiting++;
      }
      status.textContent = (saved ? saved + " saved." : "Nothing saved yet.") + (waiting ? " " + waiting + " still need" + (waiting === 1 ? "s" : "") + " your answer below." : "");
    });
    approve.classList.add("local-confirm");
    card.append(approve, status);
    return card;
  }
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
      openLocal:id=>openLocalThread(id),settings:()=>showPanel("local"),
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
        if(localRun || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(input))return;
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
        const saveRun = ()=>commit(async()=>{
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
        },title);
        const save = control(label,saveRun);
        // (Hive 9.2: a plan's Approve all uses this same save, with the same checks)
        turn.approve = () => !localRun && current() && !turn.saving ? saveRun() : Promise.resolve();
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
// Hive 9.3: Share out hands the answer's text to the system share sheet; the person chooses where it goes.
function shareAnswer(text) {
  if (typeof navigator.share !== "function" || !text) return null;
  const control = button("", async () => {
    try { await navigator.share({ text }); }
    catch (error) { if (error?.name !== "AbortError") toast("Couldn’t open the share sheet. Copy the answer instead."); }
  });
  labelAnswerButton(control, "share", "Share answer");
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
  const drafting = turn.status === "running" && !!turn.draft;
  const badge = node("span", "message-status", drafting ? "Writing… not checked yet" : turn.status === "running" ? turn.progress || reading : turn.status === "partial" ? "Partial answer, on this device" : turn.status === "stopped" ? "Stopped early, on this device" : turn.saved ? "Kept on this device" : "On this device");
  badge.dataset.status = turn.status;
  heading.append(assistantLabel(), badge);
  assistant.append(heading);
  // Streamed words are shown as they arrive, marked unchecked. The reviewed
  // answer, or an error, replaces them when the run ends.
  if (drafting) assistant.append(node("div", "message-content local-draft", turn.draft));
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
          if(localRun || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
          const request=app==="mail"?{app,view:"message",threadId:item.id,messageId:item.messageId}:{app,view:"detail",id:item.id};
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
            if (localRun || !localTurns.includes(turn)) return;
            if (!localWriter) return showPanel("local",event.currentTarget,"",null,true);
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
      if(localRun || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
      await sendLocal({app:"mail",action:"evidence",ref:turn.id,more:true},null,"Show more");
    }));
  }
  if(turn.status==="completed" && turn.input.app==="mail" && turn.input.view==="message" && turn.input.threadId && turn.input.messageId) {
    actions.append(button(turn.reply?"Review & send":"Read thread & reply",()=>{
      if(localRun || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
      const {threadId,messageId}=turn.input;
      return sendLocal(assistantStep("threads",{threadId,messageId,draft:turn.reply?turn.answer:""}),null,"Review this conversation");
    }));
  }
  if (turn.input.view==="message" && !turn.reply && turn.status==="completed" && fw?.localAllowed?.("drafts")!==false && turn.answer.includes("\n")) {
    actions.append(button("Draft locally",async event=>{
      if(localRun || !lookupEnabled || !localTurns.includes(turn) || !localActionAllowed(turn.input))return;
      if(!localWriter)return showPanel("local",event.currentTarget,"",null,true);
      const {threadId,messageId}=turn.input;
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
      if (localRun || threadSelection || !localTurns.includes(turn)) return;
      const { clarify, ...confirmed } = turn.input;
      void sendLocal(confirmed, turn);
    }));
  } else if (turn.answer && (!turn.input.action || insight)) actions.append(...[copyAnswer(spoken), turn.status === "completed" && shareAnswer(spoken)].filter(Boolean));
  // Hive 9.5: a personal fact in what you wrote is offered as a memory; it's saved only from the review that follows.
  const proposal = turn.fromComposer && !turn.saved && !turn.memoryOffered && turn.status === "completed" && turn.input.kind !== "recall" && localEnabled ? memoryProposal(turn.prompt) : null;
  if (proposal && localActionAllowed(assistantStep("recall", proposal))) {
    const offer = button("Remember this?", async () => {
      if (localRun || threadSelection || !localTurns.includes(turn)) return;
      turn.memoryOffered = true; paintLocal(turn);
      await sendLocal(assistantStep("recall", proposal), null, "Remember: " + proposal.fact);
    }, "local-source local-remember");
    offer.title = "Review this " + proposal.category + " before Hive keeps it on this device";
    actions.append(offer);
  }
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
      if (!visible() || !localEnabled || !localTurns.includes(turn) || localRun) return;
      void sendLocal({app:"hive",action:"workspace",kind:"pin",title:turn.answer.slice(0,600),source:"Local chat",apps:[]},null,"Review saved context");
    }));
  }
  if (turn.status === "completed" && !turn.input.app && turn.answer && fw?.workspace?.handoffs) {
    const links = node("div", "message-actions");
    for (const [app,label,max] of [["notes","Save to Notes",64000],["mail","Draft in Mail",16000],["calendar","Plan in Calendar",4000]]) {
      const draft = {app,action:app==="calendar" ? "event" : app==="notes" ? "note" : "mail",body:turn.answer,title:turn.prompt.slice(0,150)};
      if (turn.answer.length > max || !localActionAllowed(draft)) continue;
      links.append(button(label,()=>{
        if (!localTurns.includes(turn) || !visible() || !localEnabled || !localActionAllowed(draft)) return;
        void sendLocal(draft,null,label);
      }));
    }
    if(turn.answer.length<=30000 && localActionAllowed({app:"files"}) && localActionAllowed({app:"drafts"}))links.append(button("Save to Files",()=>{
      if(!visible() || !localEnabled || !localTurns.includes(turn) || !localActionAllowed({app:"files"}))return;
      void sendLocal(assistantStep("drive",{body:turn.answer}),null,"Review document in Files");
    }));
    answerDestinations(actions, links);
  }
  // (an app answer kept in History says which app it checked; asking again reads the latest)
  if (turn.savedApp) actions.append(button("Check again", () => {
    if (localRun || threadSelection || $("prompt").value.trim()) return toast("Send or clear your draft first.");
    $("prompt").value = turn.prompt; resizePrompt(); void sendMessage();
  }));
  if (turn.error || (turn.brief && turn.status !== "running")) actions.append(button(turn.brief ? "Refresh brief" : "Retry locally", async () => {
    if (localRun || threadSelection || !localTurns.includes(turn)) return;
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
    container.querySelector(".welcome, .empty-conversation")?.remove(); showWelcome(false);
    container.insertBefore(localMessageElement(turn), $("thread-runs"));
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
    run: localWriter ? async (task,scope) => {
      const { sharedLocalChat } = await import("../roof/local-tool.js");
      ensureEnabled();
      scope.throwIfAborted();
      chatEngine ??= sharedLocalChat();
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
  if (!state.privateReady || !state.owner || localRun || threadSelection || disposed) return;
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
  Object.assign(turn, { input, at:Date.now(), status:"running", progress:"", draft:"", error:"", answer:"", insight:"", summaries:null, grounding:null, review:"", source:"", brief:null, items:null, reply:false, needsPlace:false });
  const report = progress => {
    if (!disposed && localRun === controller && !controller.signal.aborted) {
      turn.progress = progress;
      paintLocal(turn);
    }
  };
  const partial = text => {
    if (disposed || localRun !== controller || controller.signal.aborted || typeof text !== "string") return;
    turn.draft = text;
    const container = $("messages"), follow = isAtLatest(container);
    const shown = container.querySelector('[data-device="' + turn.id + '"] .local-draft');
    if (shown) { shown.textContent = text; if (follow) jumpToLatest(); }
    else paintLocal(turn);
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
      const { sharedLocalChat, voiceExamples } = await import("../roof/local-tool.js");
      controller.signal.throwIfAborted();
      chatEngine ??= sharedLocalChat();
      const limits=await deviceBudget();
      // Hive 9.4: a draft or rewrite is written the way you write, from your own examples on this device. They go to
      // the engine with this one request and aren't kept with the turn.
      const owner=state.owner;
      const voice=voiceTasks.includes(input.task) && owner ? await voiceExamples(owner,()=>owner===state.owner && state.privateReady && localEnabled && localRun===controller,input.text,controller.signal) : [];
      controller.signal.throwIfAborted();
      result = await chatEngine.run({...input,...(voice.length?{voice}:{}),idle:limits.idle}, controller.signal, report, partial);
    }
    turn.draft = "";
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
    // Stop keeps what was written so far when it passes the same review as a finished answer: complete sentences
    // only, marked as stopped early. Anything else goes, as before.
    const kept = controller.signal.aborted && localTurns.includes(turn) && !input.app && !input.action && !input.instant
      ? await keptOnStop(input, turn.draft) : "";
    turn.draft = "";
    if (kept) { turn.answer = kept; turn.status = "stopped"; turn.review = "Stopped early. Checked on this device."; return; }
    turn.status = controller.signal.aborted ? "cancelled" : "failed";
    turn.error = controller.signal.aborted ? "Stopped on this device." :
      error.message === "unverified" ? "I don’t have a confirmed result. Ask me to check an app directly. Changes need your approval in a preview." :
      error.message === "disabled" ? "Turn on on-device tools in Hive settings." :
      error.message === "permission" ? "This source is off in Settings → Hive." :
      error.message === "missing" ? "Install Writing in Hive settings to prepare a reply." :
      input.view === "draft" ? "I couldn’t verify a local draft. Open Mail to review this thread." :
      error.message === "lookups" ? "Turn on Check InFlite data in Hive settings to use this lookup." :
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
      chatEngine?.explain(error) || "Hive could not load on this device. Try again.";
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
      void persistLocal();
      $("toast").textContent = turn.status === "stopped" ? "Stopped. The checked words are kept." : turn.status === "partial" ? "Partial reply. Ask for a shorter answer." :
        turn.answer ? "Local answer ready." : turn.error;
    }
  }
}

// Discover the writing capability from its verified marker, without starting
// an inference worker. A missing or removed pack cannot trigger a download.
async function refreshWriting() {
  const revision = ++catalogRevision, epoch = state.epoch;
  const current = () => !disposed && epoch === state.epoch && revision === catalogRevision;
  let route = null;
  try {
    // (Hive 9.1: any Writing size counts: Standard, Compact or Plus)
    const any = async () => (await Promise.all(["", "-compact", "-plus"].map(end => caches.has("inflite-hive-weights" + end)))).some(Boolean);
    if (state.privateReady && state.owner && window.WebAssembly && window.Worker && navigator.locks && window.caches && await any()) {
      const [storage, router] = await Promise.all([import("../roof/local-storage.js"), import("../roof/local-router.js")]);
      const prefs = storage.preferences();
      if (prefs.enabled && await storage.anyWriting()) route = router.writingRequest;
    }
  } catch {}
  if (current() && localWriter !== route) {
    localWriter = route;
    if (!localWriter) { if (!activeLookup) localRun?.abort(); chatEngine?.release(); }
    updateComposer();
  }
}
listen(window, "hive-local-catalog", refreshWriting);
listen(window, "hive-local-catalog", () => { scheduleIndex(5000); void showIndexStatus(); });
listen(window, "hive-history-clear", async () => {
  if (!state.owner || disposed) return;
  if (!await confirmAction(fw, "Delete the conversations kept in this browser for your account? Saved conversations in History stay.")) return;
  try { await (await deviceHistory())?.clear(); } catch { toast("Couldn’t delete conversations on this device."); return; }
  savedThreads = []; localThread = null; renderThreads();
  toast("Conversations on this device deleted.");
});
function refreshLocalSettings() {
  void routingPreferences.then(storage => {
    if (disposed) return;
    const prefs = storage?.preferences();
    if (localEnabled !== !!prefs?.enabled) {
      localEnabled = !!prefs?.enabled;
      fw?.workspace?.changed?.();
    }
    lookupEnabled = localEnabled && prefs.lookups;
    renderLocalStatus();
    if (!localEnabled) forgetCheckpoint();
    else checkpointDraft();
    if (!lookupEnabled) activeLookup?.abort();
    updateComposer();
    void loadSavedThreads();
    if (localEnabled && prefs.index) scheduleIndex(5000); else stopIndexing();
    void showIndexStatus();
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
  if (!event.key || event.key.startsWith("ifl:hive:goals:1:") || event.key.startsWith("ifl:hive:memory:1:") || event.key.startsWith("ifl:hive:voice:1:") || event.key === "inflite-hive-local-preferences" || /^ifl:display:v2:.*:(links|hive):/.test(event.key)) {
    clearAppResults(); refreshLocalSettings();
  }
});
listen(window, "focus", refreshWriting);

// Every message stays on this device: an explicit local command, an app
// lookup, an on-device tool or Hive's own chat. Never reroute a failure.
function localRequest(message = $("prompt").value.trim(), previous = recoveryHint ? null : lastVisibleTurn()) {
  if (/^\/local(?:\s|$)/i.test(message)) return message.slice(6).trim();
  const completed = previous?.status === "completed" ? previous : null;
  const prior = localTurns.includes(completed) && !completed.saving && !completed.committed && !completed.replaced ? completed : null;
  const command=capabilityRequest(message,prior,app=>fw?.localAllowed?.(app)!==false);
  if(command)return command;
  const conversation=conversationRequest(message,prior ? localTurns : []);
  if (conversation) return conversation;
  const evidence=resultFollowUp(message,localTurns.includes(completed)?completed:null);
  if(evidence)return evidence;
  const request=directRead(message);
  if(request) {
    if(request.attention) {
      request.apps=request.apps.filter(app=>localActionAllowed({app}));
      if(!request.apps.length)return {app:"hive",action:"evidence"};
    }
    const standard=localDataRequest(message,completed?.input,completed?.needsPlace);
    if(request.app==="files" || request.app==="chats")return request;
    if(request.app==="mail" || request.attention || !standard)return request;
    if(standard.app===request.app)return standard;
  }
  // (Hive 9.2: a request with several steps becomes a plan of drafts, each reviewed on its own card)
  const action = intelligenceRequest(message,prior?.input,localActionRequest) ||
    (planClauses(message) ? {app:"hive",action:"steps",text:message} : null) || localActionRequest(message,prior);
  if (action) return action;
  const lookup = localDataRequest(message, completed?.input, completed?.needsPlace);
  if (lookup) return lookup;
  if (message && message.length <= 1200) {
    const route = routeLocal("auto", message);
    if (["calculate","dates"].includes(route.task)) return { ...route, instant:true };
  }
  if (localWriter) {
    const writing = localWriter(message, completed?.input?.app ? "" : completed?.answer || "");
    if (writing) return writing;
  }
  // (Hive 9.0: the conversation's earlier written exchanges, oldest first; the engine keeps as many as fit)
  const earlier = completed && localTurns.includes(completed) ? chatHistory(completed) : [];
  return { task:"chat", text:message, previous:earlier.length ? earlier : undefined };
}
// The unbroken run of completed written exchanges that ends at the last turn. An app lookup, an action, a partial,
// stopped or failed answer, or an answer from History about an app ends the run: app data and unfinished text never
// reach the model as context.
function chatHistory(last) {
  const out = [];
  for (let i = localTurns.indexOf(last); i >= 0 && out.length < 6; i--) {
    const t = localTurns[i];
    if (t.afterId !== last.afterId || t.status !== "completed" || t.input?.app || t.input?.action || t.savedApp ||
        t.replaced || !t.prompt || !t.answer || t.prompt.length + t.answer.length > 4000) break;
    out.unshift({ prompt:t.prompt, answer:t.answer });
  }
  return out;
}
function needsLocalSetup(input) {
  if (input.action && !readsRecords(input)) return !localEnabled;
  return input.app ? !lookupEnabled : input.instant ? !localEnabled : !localWriter;
}
// Send is a round arrow with a hidden name; Set up and Plan ride stay words.
let sendGlyph;
function setSendLabel(label) {
  const send = $("send");
  sendGlyph ||= send.querySelector("svg")?.cloneNode(true);
  if (send.dataset.label === label) return;
  send.dataset.label = label;
  const arrow = label === "Send" && sendGlyph;
  send.classList.toggle("send-arrow", !!arrow);
  if (!arrow) { send.textContent = label; return; }
  const name = document.createElement("span");
  name.className = "sr-only";
  name.textContent = label;
  send.replaceChildren(sendGlyph.cloneNode(true), name);
}
function updateComposer() {
  const hasPrompt = !!$("prompt").value.trim();
  const ride = state.privateReady && !!state.owner && !threadSelection && isRideRequest();
  const request = ride ? null : localRequest();
  const setupLocal = request !== null && typeof request === "object" && needsLocalSetup(request);
  const tooLong = !ride && $("prompt").value.trim().length > 4000;
  $("send").disabled = !state.privateReady || !state.owner || !!threadSelection || !!localRun || tooLong || (!hasPrompt && !setupLocal);
  setSendLabel(setupLocal ? "Set up" : ride ? "Plan ride" : "Send");
  if (setupLocal) $("send").title = hasPrompt ? "Set up Hive" : "Set up Writing for local chat";
  else $("send").removeAttribute("title");
  $("stop-response").hidden = !localRun;
  $("send").hidden = !$("stop-response").hidden;
  $("composer-options").disabled = !!localRun;
  $("local-photo").hidden = !localEnabled || !!localRun || hasPrompt || typeof createImageBitmap !== "function";
  $("local-dictate").hidden = !localEnabled || !!localRun || hasPrompt ||
    !("processLocally" in ((window.SpeechRecognition||window.webkitSpeechRecognition)?.prototype || {}));
  if (fw) updateNativeHeader();
  $("composer-hint").textContent = recoveryHint && hasPrompt && !setupLocal ? recoveryHint :
    tooLong ? "Local supports up to 4,000 characters." :
    ride || !hasPrompt && !setupLocal ? "" :
    request?.action ? (setupLocal ? (readsRecords(request) ? "Enable InFlite data in Hive settings." : "Turn on on-device tools in Hive settings.") :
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
    request?.app ? (setupLocal ? "Enable InFlite data in Hive settings." : lookupHint(request)) :
    request?.instant ? (setupLocal ? "Turn on on-device tools in Hive settings." : "On this device") :
    setupLocal ? (hasPrompt ? "Install Writing to chat locally." : "") :
    request?.previous ? "On this device · Last Hive answer" : "On this device";
  $("composer-hint").hidden = !$("composer-hint").textContent;
}
// The shell shows "Draft open in this tab" from the snapshot: tell it when that changes, not on every keystroke.
let draftShown = false;
function draftChanged() { const now = hasDraft(); if (now !== draftShown) { draftShown = now; fw?.workspace?.changed?.(); } }
function saveDraft() { state.drafts.set(state.activeId || "new", { prompt: $("prompt").value }); draftChanged(); }
function restoreDraft(id) { const draft = state.drafts.get(id || "new"); $("prompt").value = draft?.prompt || ""; resizePrompt(); draftChanged(); }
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
  const mine = !archived && savedThreadsOwner === state.owner ? savedThreads.filter(t => words.every(word => t.title.toLowerCase().includes(word))) : [];
  if (mine.length) {
    content.push(node("h3", "thread-section", "On this device"));
    for (const t of mine) {
      const row = node("div", "thread-local");
      const b = button("", () => openLocalThread(t.id), "ifl-row hive-disclosure");
      b.setAttribute("aria-current", String(!state.activeId && localThread?.id === t.id));
      b.title = t.title;
      const text = node("span", "ifl-tx");
      text.append(node("b", "thread-name", t.title), node("small", "thread-date", ["Encrypted on this device", shortDate(t.updated)].join(" · ")));
      b.append(text);
      const remove = button("Delete", () => forgetLocalThread(t.id, t.title), "quiet-button thread-delete");
      remove.setAttribute("aria-label", "Delete “" + t.title + "” from this device");
      row.append(b, remove);
      content.push(row);
    }
    if (rows.length) content.push(node("h3", "thread-section", "Saved"));
  }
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
  if (!rows.length && !mine.length && !threadsError) content.push(emptyState(threadsRequest ? "Loading conversations…" :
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
  if (!more && !search) void loadSavedThreads();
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
  return { id, cursor, receipts: new Map(), request: null, timer: null, failures: 0 };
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
  const receipts = threadView ? [...threadView.receipts] : [];
  if (!receipts.length) { previous?.remove(); updateLatestControl(); return; }
  messages.querySelector(".welcome, .empty-conversation")?.remove(); showWelcome(false);
  const nearBottom = isAtLatest(messages);
  const old = new Map([...previous?.children || []].map(card => [card.dataset.threadKey, card]));
  const list = node("section", "thread-runs");
  list.id = "thread-runs"; list.setAttribute("aria-label", "Conversation activity");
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
  if (previous) previous.replaceWith(list); else messages.append(list);
  if (nearBottom) jumpToLatest(); else updateLatestControl();
}
function applyThreadChanges(view, changes) {
  let refresh = false;
  for (const { kind, id, operation, entry } of changes) {
    if (kind === "ride_receipt") {
      if (operation === "remove") refresh = view.receipts.delete(id) || refresh;
      else if (entry?.receipt) { view.receipts.set(id, entry.receipt); refresh = true; }
    } else if (kind === "answer") {
      const old = state.messages.find(message => message.id === id);
      if (operation === "remove" && old) {
        state.messages = state.messages.filter(message => message.id !== id);
        $("messages").querySelector('[data-message-id="' + CSS.escape(id) + '"]')?.remove();
        updateLatestControl();
      } else if (entry?.message && (!old || Number(entry.message.updated_at) >= (Number(old.updated_at) || 0))) {
        updateMessage(entry.message, view.id);
      }
    }
  }
  if (refresh) renderThreadExtras();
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
    if (!stopped && !request.signal.aborted && view === threadView && visible() && hasMore) view.timer = setTimeout(refreshThreadView, 0);
  }
}
function replaceConversationUrl(id) { if (fw) { if (!routing && !routeSyncSuppressed && shown) fw.nav.go(fw.nav.href("conversations", id || null), { replace: true }); return; } const url = new URL(location.href); if (id) url.searchParams.set("conversation", id); else url.searchParams.delete("conversation"); history.replaceState(null, "", url.pathname + url.search); }
async function selectConversation(id, { preserveDraft = false } = {}) {
  cancelThreadSelection();
  const request = new AbortController(), generation = ++state.navigation;
  threadSelection = request; pauseThreadUpdates(); navigation(false);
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
    threadSelection = null; $("messages").removeAttribute("aria-busy");
    clearThreadView();
    if (snapshot) {
      threadView = createThreadView(id, snapshot.cursor);
      for (const entry of snapshot.entries) if (entry.kind === "ride_receipt" && entry.receipt) threadView.receipts.set(entry.id, entry.receipt);
    }
    if (state.activeId !== id) clearLocalTurns(id);
    state.conversation = result.conversation; state.activeId = id; state.messages = result.messages || [];
    setConversationTitle(state.conversation.title || "Untitled conversation"); $("conversation-menu").hidden = false; $("conversation-menu").open = false;
    $("archive-conversation").textContent = state.conversation.archived ? "Restore conversation" : "Archive";
    state.messagePage = { hasMore: !!result.hasMore, nextBeforeId: result.nextBeforeId }; $("older-history").hidden = !state.messagePage.hasMore;
    restoreDraft(id); recoverLocal(); renderMessages(); renderThreads(); updateComposer(); replaceConversationUrl(id); $("conversation-status").textContent = "";
  } catch (error) { if (threadSelection === request && generation === state.navigation && !error.accountChanged) {
    threadSelection = null; $("messages").removeAttribute("aria-busy");
    $("conversation-status").replaceChildren(node("span", "", errorText(error)));
    if (error.status === 404 && !state.activeId) {
      setConversationTitle("Conversation unavailable"); renderMessages();
      $("conversation-status").append(button("Start a new conversation", () => newConversation(), "text-button"));
    } else if (error.status !== 404) $("conversation-status").append(button("Retry opening", () => selectConversation(id, { preserveDraft }), "text-button"));
    updateComposer();
    if (state.activeId) void refreshThreadView();
  } }
}
function newConversation() {
  if (localDraft && !state.activeId) $("prompt").value = "";
  clearLocalTurns(); sheets.closeAll(); cancelThreadSelection(); clearThreadView(); $("conversation-status").replaceChildren(); saveDraft(); state.navigation++; state.activeId = null; state.conversation = null; state.messages = []; state.messagePage = {}; setConversationTitle("New conversation"); $("conversation-menu").hidden = true; $("older-history").hidden = true; restoreDraft(null); renderMessages(); renderThreads(); updateComposer(); replaceConversationUrl(null); navigation(false); $("prompt").focus(); }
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
  const generation = state.navigation, mode = snapshot.mode || "personal";
  const result = await api("conversations", "POST", { title: (snapshot.prompt ?? $("prompt").value).trim().slice(0, 80) || "New conversation", mode }, { signal: lease.signal });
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
  const hidden = !(localTurns.length || state.messages.length || threadView?.receipts.size) || isAtLatest($("messages"));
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
  showWelcome(false);
  if (!localTurns.length && !state.messages.length && !threadView?.receipts.size) {
    if (fw && state.activeId) {
      const empty = emptyState("No messages yet");
      empty.classList.add("empty-conversation");
      container.append(empty);
      updateLatestControl();
      return;
    }
    const welcome = $("welcome-template").content.cloneNode(true);
    const suggestions = welcome.querySelector(".suggestions-toggle");
    if (fw) suggestions.remove();
    else suggestions.addEventListener("click", () => expandSuggestions($("hive-more").hidden));
    welcome.querySelector(".welcome").addEventListener("keydown", event => {
      if (event.key !== "Escape" || $("hive-more").hidden) return;
      event.stopPropagation();
      expandSuggestions(false);
      suggestionsToggle()?.focus();
    });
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
    container.append(welcome); syncHistory(); showWelcome(true);
    updateLatestControl();
    return;
  }
  const savedIds = new Set(state.messages.map(message => message.id));
  const byAnchor = new Map();
  for (const turn of localTurns) {
    if (!savedIds.has(turn.afterId)) container.append(localMessageElement(turn));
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
  jumpToLatest();
}
function messageContext(message) {
  const recorded = message.context || [];
  const links = new Map();
  const attached = [];
  for (const item of recorded) {
    if (item.kind === "conversation_context") {
      const path = conversationContextPath(item, location.origin);
      if (path && !links.has(path)) links.set(path, item);
    } else attached.push(item);
  }
  if (!links.size && !attached.length) return null;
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
  if (attached.length) {
    const chips = node("div", "context-note context-chips");
    chips.setAttribute("aria-label", "Context used for this response");
    const appNames = { notes: "Notes", mail: "Mail", hive: "Hive" };
    for (const item of attached) {
      const app = item.kind === "app_source" && appNames[item.app];
      const title = (app ? app + " · " : "") + (item.path || item.title || item.kind);
      chips.append(node("span", "context-chip", title + ((item.kind === "mail" || app) && item.truncated ? " · Partial context" : "")));
    }
    group.append(chips);
  }
  return group;
}
// Saved answers from earlier Hive versions are read-only. Sending a new
// message in the same conversation always runs on this device.
function messageElement(message) {
  const group = node("section", "turn"); group.dataset.messageId = message.id;
  const user = node("article", "message user"), userBody = node("div", "message-content", message.prompt); user.append(userBody); group.append(user);
  const assistant = node("article", "message assistant"), heading = node("div", "message-heading");
  heading.append(assistantLabel());
  const status = node("span", "message-status", message.status === "completed" ? "" : message.status === "running" ? "Incomplete" : message.status || ""); status.dataset.status = message.status; status.hidden = message.status === "completed"; heading.append(status); assistant.append(heading);
  const body = node("div", "message-content");
  renderAnswer(body, message.answer || "", message.sources || []);
  assistant.append(body, sourceList(message.sources));
  if (message.error_code || message.errorMessage) assistant.append(node("p", "message-error", message.errorMessage || "This response is " + (message.status || "unavailable") + ". " + String(message.error_code || "").replaceAll("_", " ")));
  const used = messageContext(message);
  if (used) assistant.append(used);
  const actions = node("div", "message-actions");
  if (message.answer) actions.append(...[copyAnswer(message.answer), shareAnswer(message.answer)].filter(Boolean));
  if (message.answer && fw?.workspace?.handoffs) {
    const title = (state.conversation?.title || "Hive answer").slice(0, 160);
    const handoff = (app, kind, payload) => async event => busy(event.currentTarget, async () => {
      const result = await fw.workspace.handoffs.send(app, kind, payload);
      if (result?.ok === false || result === false) toast("That app could not open. Your answer is still here.");
    });
    const links = node("div", "message-actions");
    if (message.answer.length <= 16000) links.append(button("Draft in Mail", handoff("mail", "text", { subject: title, text: message.answer })));
    if (message.answer.length <= 64000) links.append(button("Save to Notes", handoff("notes", "note-draft", { title, text: message.answer })));
    if (message.answer.length <= 4000) links.append(button("Plan in Calendar", handoff("calendar", "event-draft", { title, description: message.answer })));
    answerDestinations(actions, links);
  }
  assistant.append(actions); group.append(assistant); return group;
}
function updateMessage(message, conversationId) {
  if (state.activeId !== conversationId) return;
  const index = state.messages.findIndex(m => m.id === message.id); if (index < 0) state.messages.push(message); else state.messages[index] = message;
  const container = $("messages"), nearBottom = isAtLatest(container);
  const old = container.querySelector('[data-message-id="' + CSS.escape(String(message.id)) + '"]');
  if (old) old.replaceWith(messageElement(message));
  else { container.querySelector(".welcome, .empty-conversation")?.remove(); showWelcome(false); container.insertBefore(messageElement(message), $("thread-runs")); }
  if (nearBottom) jumpToLatest();
  else updateLatestControl();
}
function resizePrompt() {
  const el = $("prompt");
  el.style.removeProperty("height");
  el.style.height = Math.min(el.scrollHeight, matchMedia(mobileQuery).matches ? 140 : 180) + "px";
}
async function receiveHandoff(token, lease = {}) {
  const ownerEpoch = state.epoch, episode = routeEpoch;
  const current = () => !disposed && shown && ownerEpoch === state.epoch && episode === routeEpoch && !lease.signal?.aborted && (!lease.current || lease.current());
  if (!fw?.workspace?.handoffs || !current()) return { ok: false };
  await ready; if (!current() || !state.privateReady) return { ok: false };
  const handoff = fw.workspace.handoffs.take(token);
  if (!current()) return { ok: false };
  if (handoff?.kind !== "race-question") return { ok: false };
  // A fixed, editable question. Nothing is sent until the person submits it,
  // and an existing draft is never replaced.
  if (isBusy()) {
    toast("Your draft is still here. Start a new conversation when you’re ready.");
    return {ok:false};
  }
  routeSyncSuppressed++;
  try {
    newConversation();
    $("prompt").value = "Compare my cycling performance and synced time trial predictions. How should I pace my next race?";
    saveDraft(); resizePrompt(); updateComposer();
    toast("Review the question, then send it to Hive.");
    const generation=state.navigation;
    setTimeout(()=>{
      if(!disposed && shown && ownerEpoch===state.epoch && episode===routeEpoch && generation===state.navigation && !state.activeId)replaceConversationUrl(null);
    },0);
    return {ok:true};
  } finally { routeSyncSuppressed--; }
}
// Hive 9.4: Ask Hive from Search, in any app. The question is put in the composer of a new conversation for the
// person to send or change; a draft already there is never replaced.
function askFromSearch(question, current) {
  if (typeof question !== "string" || question.trim().length < 2 || question.length > 300 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(question)) return { ok:false };
  if (!state.privateReady) return { ok:false };
  if (isBusy()) { toast("Your draft is still here. Send or clear it, then ask again."); return { ok:false }; }
  const ownerEpoch = state.epoch, episode = routeEpoch;
  routeSyncSuppressed++;
  try {
    newConversation();
    $("prompt").value = question.trim();
    saveDraft(); resizePrompt(); updateComposer();
    $("prompt").focus({ preventScroll:true });
    toast("Review the question, then send it to Hive.");
    const generation = state.navigation;
    setTimeout(() => {
      if (current() && ownerEpoch === state.epoch && episode === routeEpoch && generation === state.navigation && !state.activeId) replaceConversationUrl(null);
    }, 0);
    return { ok:true };
  } finally { routeSyncSuppressed--; }
}
// A ride plan opens the ride planner; every other message runs on this device.
async function sendMessage(event) {
  event?.preventDefault();
  if (localRun || $("send").disabled) return;
  if (isRideRequest()) { await openRideWatch($("send"), $("prompt").value); return; }
  const local = localRequest();
  if (typeof local === "string") await showPanel("local", $("send"), local);
  else if (needsLocalSetup(local)) await showPanel("local", $("send"), "", null, true);
  else if (local.app || local.text || local.instant) await sendLocal(local);
}
function stopResponse() { localRun?.abort(); }
async function keptOnStop(input, draft) {
  const words = typeof draft === "string" ? draft.trim().match(/^[^]*[.!?](?=\s|$)/)?.[0].trim() : "";
  if (!words || input.task !== "chat" || typeof input.text !== "string") return "";
  try {
    const { reviewLocalAnswer, withoutFiller } = await import("../roof/local-model.js");
    const text = withoutFiller(words);
    if (!text) return "";
    reviewLocalAnswer("chat", input.text, text);
    return text;
  } catch { return ""; }
}
async function refreshHealth() { const data = await api("health", "GET", undefined, { timeout: 20000 }); state.health = data; renderHealth(); return data; }
async function showPanel(name, trigger, request = "", settingsHost = null, downloads = false) {
  if (name === "local") {
    if (!state.privateReady || !state.owner || disposed || sheets.top()?.el.id === "local-dialog") return;
    const owner = state.owner, epoch = state.epoch;
    if (localRun) return;
    chatEngine?.release();
    const local = new AbortController();
    const host = settingsHost || fw;
    let leaving = false;
    setTimeout(() => void showIndexStatus(), 0);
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
      if (!sheet.closed && !disposed && epoch === state.epoch && owner === state.owner) mountSyncScreen(local.signal, host);
    } catch {
      if (!sheet.closed) $("local-status").textContent = "Reconnect and open Hive again.";
    }
    return;
  }
  if (name === "follow-through") return openFollowThrough(trigger);
  if (name === "ride-watch") return openRideWatch(trigger);
  if (name === "history") { sheets.closeAll(); navigation(true, { search: false }); return; }
  if (name === "workspace") { openDialog("workspace", trigger); return; }
  if (name !== "briefs") return;
  openDialog("briefs", trigger, { onClose: () => { briefListRequest?.abort(); briefListRequest = null; showBriefList(); } });
  try { await loadBriefs(); } catch (error) { toast(errorText(error)); }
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
    list.replaceChildren(...(rows.length ? rows : [emptyState("No saved briefs yet", "Briefs saved in earlier versions of Hive appear here with their sources.")]));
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
async function bootstrap() {
  const epoch = state.epoch;
  $("session-notice").textContent = "Checking your session…"; root.classList.add("session-check");
  try {
    const [health, storage] = await Promise.all([refreshHealth(), routingPreferences]);
    if (disposed || state.epoch !== epoch) return;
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
      state.privateReady = true; void refreshWriting(); void loadSavedThreads(); syncSoon(1500); fw?.workspace?.changed(); root.classList.remove("session-check"); renderMessages(); renderHealth();
      if (!fw) reopenEditor();
      if (!fw && location.hash === "#ride-watch") await openRideWatch();
      if (!fw && location.hash === "#follow-through") await openFollowThrough();
      return;
    }
    const history = loadThreads();
    state.privateReady = true; void refreshWriting(); void loadSavedThreads(); syncSoon(1500); fw?.workspace?.changed(); root.classList.remove("session-check"); renderHealth();
    const id = fw ? null : new URL(location.href).searchParams.get("conversation"); if (id) await selectConversation(id); else renderMessages();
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
      if (state.privateReady && state.owner) { root.classList.remove("session-check"); reopenEditor(); void refreshThreadView(); }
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
  for (const el of all("[data-open]")) el.addEventListener("click", () => showPanel(el.dataset.open, el));
  $("new-chat").addEventListener("click", () => newConversation());
  for (const event of ["input","compositionstart","compositionend"]) $("conversation-search").addEventListener(event, filterThreads);
  $("show-archived").addEventListener("change", loadThreads);
  $("clear-conversation-search").addEventListener("click", () => {
    $("conversation-search").value = ""; filterThreads(); $("conversation-search").focus();
  });
  listen($("messages"), "scroll", updateLatestControl, { passive: true });
  $("jump-to-latest").addEventListener("click", () => jumpToLatest({ focus: true }));
  $("load-older-messages").addEventListener("click", e => loadOlderMessages(e.currentTarget));
  $("prompt").addEventListener("focus", () => {
    if (state.privateReady && localEnabled) localResume.prepare();
  });
  $("prompt").addEventListener("input", () => {
    saveDraft(); checkpointDraft(); resizePrompt(); updateComposer();
  });
  $("prompt").addEventListener("keydown", event => { if (event.key === "Enter" && !event.isComposing && !event.shiftKey && (event.ctrlKey || event.metaKey || !matchMedia("(pointer:coarse)").matches)) { event.preventDefault(); if (!$("send").disabled) $("composer").requestSubmit(); } });
  $("composer").addEventListener("submit", event => sendMessage(event)); $("stop-response").addEventListener("click", stopResponse);
  $("upgrade-storage").addEventListener("click", e => busy(e.currentTarget, async () => { await api("setup", "POST", { confirm: true }); await bootstrap(); toast("Workspace storage is ready."); }));
  $("rename-conversation").addEventListener("click", e => busy(e.currentTarget, async () => { const id = state.activeId; if (!id) return; const title = await promptValue(fw, "Conversation title", state.conversation.title); if (!title?.trim()) return; await api("conversations/" + encodeURIComponent(id), "PATCH", { title: title.trim() }); await selectConversation(id); await loadThreads(); }));
  $("archive-conversation").addEventListener("click", e => busy(e.currentTarget, async () => { const id = state.activeId; if (!id) return; await api("conversations/" + encodeURIComponent(id), "PATCH", { archived: !state.conversation.archived }); newConversation(); await loadThreads(); }));
  $("delete-conversation").addEventListener("click", e => busy(e.currentTarget, async () => { const id = state.activeId; if (!id || !await confirmAction(fw, "Delete this conversation and its saved messages?")) return; await api("conversations/" + encodeURIComponent(id), "DELETE"); state.drafts.delete(id); newConversation(); await loadThreads(); }));
  $("export-conversation").addEventListener("click", e => busy(e.currentTarget, () => download("conversations/" + encodeURIComponent(state.activeId) + "/export", titleFilename(state.conversation.title))));
  listen(document, "visibilitychange", () => { if (document.visibilityState === "hidden") { stopPrivateWork(); stopIndexing(); activeLookup?.abort(); pauseThreadUpdates(); if (!fw) root.classList.add("session-check"); } else { verifyVisibleSession(); scheduleIndex(5000); syncSoon(2000); } });
  listen(window, "focus", verifyVisibleSession); listen(window, "pagehide", () => { activeLookup?.abort(); pauseThreadUpdates(); if (!fw) root.classList.add("session-check"); }); listen(window, "pageshow", event => { if (event.persisted) verifyVisibleSession(); });
  return bootstrap();
}
function updateNativeHeader() {
  if (!fw || disposed || !shown) return;
  headerWelcome = welcomeShown;
  fw.header.set({ title: "Hive", compactTitle: "Hive", line: "", sections: false, crumb: { text: "InFlite", app: "hive" },
    acts: [
      { icon: "search", scope: "app", label: "Find a conversation", run: () => { sheets.closeAll(); navigation(true); } },
      welcomeShown ? { icon: "sparkle", label: "Suggestions", run: () => expandSuggestions(!!$("hive-more")?.hidden) } :
        { icon: "plus", label: "New conversation", run: () => newConversation() },
      { icon: "more", label: "Hive tools", run: () => showPanel("workspace") },
    ],
  });
  if (welcomeShown) expandSuggestions(!$("hive-more")?.hidden);
}
function hasDraft() {
  return !!editorDraft || !!$("prompt")?.value.trim() || [...state.drafts.values()].some(draft => draft.prompt?.trim());
}
function isBusy() { return !disposed && (hasDraft() || !!localRun || !!localResume.pending || all(".busy-label").length > 0); }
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
  if (intent === "ask") return askFromSearch(object, current);
  if (intent === "open-local") {
    if (typeof object !== "string" || !/^[0-9a-f-]{36}$/.test(object)) return { ok: false };
    await openLocalThread(object); return { ok: true };
  }
  if (intent === "new") { newConversation(); return { ok: true }; }
  if (["briefs", "settings", "local"].includes(intent)) { await showPanel(intent === "briefs" ? "briefs" : "local"); return { ok: true }; }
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
  snapshot: () => ({ status: state.privateReady ? "ready" : "loading", availability: { local: state.privateReady && localEnabled, draft: hasDraft(), saving: !!localRun, pending: 0 },
    actions: [{ id: "new", label: "New conversation", enabled: state.privateReady }, { id: "local", label: "Hive settings", enabled: state.privateReady }], files: workspaceFiles() }),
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
  shown = false; ++routeEpoch; disposed = true; ++state.epoch;
  clearLocalTurns(); stopIndexing();
  lifetime.abort(); clearThreadView();
  for (const controller of state.controllers) controller.abort(); state.controllers.clear();
  sheets?.closeAll(); activeToast?.close(); providerOff?.(); providerOff = null;
  state.drafts.clear(); threadSearch=null; state.messages = []; state.conversations = []; state.briefs = []; state.owner = null;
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
        if(!$("prompt").value.trim() && !localRun) {
          $("prompt").value="Run "+workflows[kind].title.toLowerCase();
          resizePrompt();updateComposer();
        }
        return;
      }
      if (key === "follow-through") { await openFollowThrough(); return; }
      if (key === "ride-watch") { await openRideWatch(); return; }
      if (key === "briefs") {
        await showPanel("briefs");
        if (generation === routeEpoch) { if (id) await showBrief(id); else showBriefList(); }
      } else if (key === "settings" || key === "local") await showPanel("local");
      else {
        // Conversations, and links from earlier Hive versions (runs, tasks,
        // environments), open the conversation view.
        if (key === "conversations" && id && id !== state.activeId) await selectConversation(id);
        else if (!id && restored) forgetCheckpoint();
        if (generation === routeEpoch) {
          reopenEditor();
          const starter=takeStarter(state.owner);
          if(starter && localEnabled && !$("prompt").value.trim() && !localRun) {
            $("prompt").value=starter;
            resizePrompt();updateComposer();
          }
        }
      }
      if (generation === routeEpoch) { resizePrompt(); updateComposer(); void refreshThreadView(); }
    } catch (error) { if (!error.accountChanged) toast(errorText(error)); }
    finally { if (generation === routeEpoch) routing = false; }
  },
  hide() { if (disposed) return; stopPrivateWork(); activeLookup?.abort(); clearNativeKeyboard(); shown = false; ++routeEpoch; routing = false; saveDraft(); if (threadSelection) { cancelThreadSelection(); $("conversation-status").replaceChildren(); } pauseThreadUpdates(); sheets.closeAll(); },
  back() { const top = sheets.top(); if (top) { top.now(); return true; } return false; },
  // Settings → Hive opens Hive: it holds every Hive preference.
  async settingsPanel(host, current = () => true) {
    await ready; if (disposed || !current()) return;
    return showPanel("local", null, "", host);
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
