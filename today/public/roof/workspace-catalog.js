// Workspace manifest v1. These describe trusted first-party integrations, not a
// security sandbox or a grant of browser/server permissions. No app data lives here.
import { REGISTRY, canonicalAppId, canonicalHivePath, hiveReference, hiveRunReference } from "./router.js";
export const WORKSPACE_MANIFEST_VERSION = 1;
const app = (id, href, capabilities) => Object.freeze({
  manifestVersion: WORKSPACE_MANIFEST_VERSION, id, name: REGISTRY[id].name, icon: id, href, pane: true,
  trust: "first-party", formFactors: Object.freeze(["phone", "desktop"]),
  capabilities: Object.freeze(capabilities),
  workspace: Object.freeze({ css: `/${id}/roof/workspace.css` }),
});
export const WORKSPACE_APPS = Object.freeze([
  app("hive", "/hive/", ["view", "local-search", "reviewed-handoffs", "save-to-files"]),
  app("calendar", "/calendar/#week", ["view", "local-search", "save-to-files"]),
  app("notes", "/notes/#all", ["view", "local-search", "save-to-files"]),
  app("people", "/people/#contacts", ["view", "local-search"]),
  app("fitness", "/fitness/#feed", ["view", "local-search", "share-on-request", "open-from-files", "save-to-files"]),
  app("weather", "/weather/#now", ["view", "local-search", "location-on-request"]),
  app("markets", "/markets/#today", ["view", "local-search"]),
  app("chats", "/chats/", ["view", "encrypted-messaging"]),
  app("mail", "/mail/", ["view", "isolated-message-body", "open-from-files", "save-to-files"]),
]);
export const WORKSPACE_APP_NAMES = Object.freeze(Object.fromEntries(WORKSPACE_APPS.map(app => [app.id, app.name])));
export function getWorkspaceApp(id) {
  const key = canonicalAppId(id);
  return WORKSPACE_APPS.find(a => a.id === key) || null;
}

export const sections = Object.freeze({
  hive: ["conversations", "tasks", "environments", "briefs", "settings"],
  calendar: ["week", "agenda"], notes: ["all"], people: ["contacts"],
  fitness: [...new Set([...REGISTRY.fitness.sections.map(([id]) => id), ...REGISTRY.fitness.stay])],
  weather: ["now", "days", "radar", "warnings"],
  markets: ["today", "holdings", "news"],
  chats: ["chats", "friends"],
  mail: ["inbox", "later", "done", "sent", "trash", "people", "updates", "drafts"],
});
const day = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s).toJSON()?.slice(0, 10) === s;
const objectId = (s) => /^[A-Za-z0-9_-]{1,40}$/.test(s);
// Persist only an app's known internal screen/object reference. Reject rather
// than strip queries: auth codes, location parameters and share payloads must
// never survive as a saved workspace, even if the live router accepts them.
export function safeWorkspaceRoute(id, route) {
  id = canonicalAppId(id);
  route = canonicalHivePath(route);
  const a = getWorkspaceApp(id);
  if (!a || typeof route !== "string" || route.length > 160 || /[?%\\\s\u0000-\u001f\u007f]/.test(route)) return null;
  const base = `/${id}/`;
  if (route === base) return a.href;
  if (!route.startsWith(base + "#")) return null;
  const hash = route.slice(base.length + 1), at = hash.indexOf("="), key = at < 0 ? hash : hash.slice(0, at), value = at < 0 ? null : hash.slice(at + 1);
  if (["calendar", "notes", "people"].includes(id) && key === "item" && /^[a-f0-9]{32}$/.test(value || "")) return route;
  if (id === "fitness" && hash === "social") return a.href;
  if (value === null && sections[id].includes(key)) return route;
  if (id === "hive" && (key === "runs" || key === "tasks") && hiveRunReference(value)) return route;
  if (id === "hive" && ["conversations", "tasks", "briefs"].includes(key) && (key === "conversations" ? hiveReference(value) : objectId(value || ""))) return route;
  if ((id === "fitness" || id === "weather") && key === "day" && day(value || "")) return route;
  if ((id === "fitness" && key === "act" || id === "mail" && key === "thread" || id === "chats" && key === "open") && objectId(value || "")) return route;
  if (id === "markets" && key === "s" && /^[A-Za-z^][A-Za-z0-9.^=-]{0,39}$/.test(value || "")) return route;
  return null;
}
