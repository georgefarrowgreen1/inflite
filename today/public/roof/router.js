// InFlite framework: routes and module descriptors. Full public contract: docs/framework-contract.md.
const fz = (o) => Object.freeze(o);
const secs = (l) => fz(l.map((s) => fz(s)));
export const REGISTRY = fz({
  hive: fz({
    app: "hive", name: "Hive", icon: "/hive.svg", path: "/hive/",
    entry: "/hive/roof/module.js", connector: "/hive/roof/connector.js",
    css: fz(["/hive/assets/style.css"]),
    sections: secs([["conversations", "Conversations"]]),
    aliases: fz({new: "conversations", tasks: "conversations", runs: "conversations", environments: "conversations", briefs: "conversations", settings: "conversations", "ride-watch": "conversations", "follow-through": "conversations", "routine-morning":"conversations", "routine-inbox":"conversations", "routine-training":"conversations", "routine-markets":"conversations", "routine-race":"conversations"}),
    stay: fz(["conversations", "tasks", "briefs", "runs", "environments", "settings"]),
  }),
  calendar: Object.freeze({app:"calendar", name: "Calendar", path: "/calendar/", entry: "/calendar/roof/releases/4.38.2/calendar.js", connector: "/calendar/roof/releases/4.38.2/connector.js", css: fz(["/organise/releases/4.38.2/organise.css"]), sections: secs([["week", "Week"], ["agenda", "Month"]]), aliases: fz({item:"week",new:"week",date:"week"}), stay:fz(["item","date"])}),
  notes: Object.freeze({app:"notes", name: "Notes", path: "/notes/", entry: "/notes/roof/releases/4.38.2/notes.js", connector: "/notes/roof/releases/4.38.2/connector.js", css: fz(["/organise/releases/4.38.2/organise.css"]), sections: secs([["all", "All notes"]]), aliases: fz({item:"all",new:"all"}), stay:fz(["item"])}),
  people: Object.freeze({app:"people", name: "People", path: "/people/", entry: "/people/roof/releases/4.38.2/people.js", connector: "/people/roof/releases/4.38.2/connector.js", css: fz(["/organise/releases/4.38.2/organise.css"]), sections: secs([["contacts", "Contacts"]]), aliases: fz({item:"contacts",new:"contacts",friend:"contacts"}), stay:fz(["item","friend"])}),
  weather: fz({
    app: "weather",
    name: "Weather",
    path: "/weather/",
    entry: "/weather/roof/weather.js",
    connector: "/weather/roof/connector.js",
    css: fz(["/weather/roof/weather.css", "/weather/roof/wxcore.css", "/weather/roof/wxsettings.css", "/weather/roof/radar.css"]),
    sections: secs([["now", "Now"], ["days", "16 Days"], ["radar", "Radar"], ["warnings", "Warnings"]]),
    aliases: fz({ day: "days", settings: "now" }),
  }),
  markets: fz({
    app: "markets",
    name: "Markets",
    path: "/markets/",
    link: "finance",
    entry: "/markets/roof/markets.js",
    connector: "/markets/roof/connector.js",
    css: fz(["/markets/roof/markets.css"]),
    sections: secs([["today", "Today"], ["holdings", "Holdings"], ["news", "News"]]),
    aliases: fz({ s: "today", income: "holdings", isa: "holdings", vs: "holdings", about: "holdings" }),
  }),
  fitness: fz({
    app: "fitness",
    name: "Fitness",
    path: "/fitness/",
    idb: "fitness",
    entry: "/fitness/roof/fitness.js",
    connector: "/fitness/roof/connector.js",
    css: fz(["/fitness/roof/fitness.css", "/fitness/roof/fxviews.css"]),
    sections: secs([["feed", "Feed"], ["routes", "Routes"], ["you", "You"]]),
    aliases: fz({ social: "feed", today: "you", training: "you", activities: "you", progress: "you", plan: "you", day: "you", offer: "you", settings: "you", act: "you" }),
    stay: fz(["you", "today", "training", "activities", "progress"]),
  }),
  mail: fz({
    app: "mail",
    name: "Mail",
    path: "/mail/",
    link: "email",
    entry: "/mail/roof/mail.js",
    connector: "/mail/roof/connector.js",
    css: fz(["/mail/roof/mail.css", "/mail/roof/reader.css", "/mail/roof/mailsheets.css"]),
    sections: secs([["inbox", "Inbox"], ["later", "Later"], ["done", "Done"], ["sent", "Sent"], ["trash", "Trash"]]),
    aliases: fz({ thread: "inbox", settings: "inbox", signin: "inbox", people: "inbox", updates: "inbox", drafts: "sent" }),
    stay: fz(["thread"]),
  }),
  chats: fz({
    app: "chats",
    id: "chat",
    name: "Chats",
    path: "/chats/",
    tab: "chats",
    link: "chat",
    idb: "inflight",
    entry: "/chats/roof/chats.js",
    connector: "/chats/roof/connector.js",
    service: "/chats/roof/service.js",
    css: fz(["/chats/roof/chats.css", "/chats/roof/chsheets.css", "/chats/cards.css"]),
    sections: secs([["chats", "Chats"], ["friends", "Friends"]]),
    aliases: fz({ open: "chats", settings: "chats", account: "chats", flightlog: "chats", share: "chats", requests: "friends", add: "friends" }),
    stay: fz(["open"]),
    raw: fz(["share"]),
    skip: fz({ paths: fz(["/chats/in/"]), query: fz(["engine"]) }),
  }),
});

// The tab bar: [label, href, glyph], as the shared block's IFL.hub.tabs has them (keys, not words).
export const TABS = Object.freeze({
  today: Object.freeze(["Today", "/", "sun"]),
  chats: Object.freeze(["Chats", "/chats/", "bubble"]),
  apps: Object.freeze(["Apps", "/#apps", "grid"]),
  you: Object.freeze(["Settings", "/#settings", "sliders"]),
});

// A path of this site's, as the shared block's rule has it: starts /, not //, no \ and nothing unseen, ≤ 200 characters.
export const ownPath = (p) => typeof p === "string" && p.length <= 200 && /^\/(?!\/)/.test(p) && !/[\\\u0000-\u001f\u007f]/.test(p);

const ARG = /^[\w.^=-]{1,40}$/;
const QUERY_MAX = 400;
const HREF_MAX = 2048;
const RAW_MAX = 7000;
const BASE = "https://router.invalid";
export const canonicalAppId = id => id === "atlas" ? "hive" : id;
export const canonicalHivePath = path => typeof path === "string" ? path.replace(/^\/atlas(?=\/|[?#]|$)/, "/hive") : path;
const argOf = (s) => (typeof s === "string" && ARG.test(s) ? s : null);
// Migration 6 names imported conversations with the owner's UTF-8 bytes in
// lowercase hex. Keep that exact form bounded to the existing 160-char workspace
// route limit; other apps and Hive task/brief identifiers retain their limits.
export const hiveReference = (value) => typeof value === "string" && /^(?:[A-Za-z0-9_-]{1,40}|legacy-(?:[a-f0-9]{2}){1,60}-(?:research|developer|personal|fitness|tasks))$/.test(value) ? value : null;
export const hiveRunReference = (value) => typeof value === "string" && /^(?:[bcs]_[A-Za-z0-9_-]{1,38}|a_[A-Za-z0-9_-]{1,80})$/.test(value) ? value : null;
const hiveTaskReference = (value) => hiveRunReference(value) || argOf(value);
// (You's arg and Weather's, as stage 1 had them: [\w-] only, never decoded)
const arg1 = (s) => (typeof s === "string" && /^[\w-]{1,40}$/.test(s) ? s : null);
const filesFolder = (s) => typeof s === "string" && /^[A-Za-z0-9_-]{32}$/.test(s) ? s : null;
// (an arg as the address writes it: decoded once; a bad % → null)
const argIn = (s) => { try { return argOf(decodeURIComponent(s)); } catch (_) { return null; } };
const hiveArgIn = (s) => { try { return hiveReference(decodeURIComponent(s)); } catch (_) { return null; } };
// (whether an app's routes are ours: roof true (every app) or a map with the app's flag true)
const isOn = (roof, app) => roof === true || (!!roof && typeof roof === "object" && roof[app] === true);

// parse(href, { roof, origin }) → Route | null (null: not the framework's, so a normal navigation).
//   href: a path ("/weather/#radar") or an absolute http(s) URL of this origin (a link's a.href). origin defaults to
//   globalThis.location.origin; an absolute URL of any other origin, a protocol-relative "//x", anything with a \ or a
//   control character, or over 2048 characters not counting its query → null. The query alone may be any length: past
//   400 characters it's dropped ("") and the route kept (§3.3).
//   roof: false (no app is ours), true (every app: only the frame's re-parse of an address it already accepted), or a
//   map { [app]: boolean } (the caller's `session.hub ? session.apps : false`): an app's paths are ours only where its
//   flag is true, else null (a normal navigation); tabs always are.
export function parse(href, { roof = false, origin, workspace = false } = {}) {
  if (typeof href !== "string" || !href) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(href)) return null;
  // (the length cap is on the address less its query: from the first ? before any # up to that #)
  const h = href.indexOf("#"), q = href.indexOf("?");
  const qLen = q >= 0 && (h < 0 || q < h) ? (h < 0 ? href.length : h) - q : 0;
  // (a raw key's hash (Chats' #share=…) is capped on its own, RAW_MAX; whether the path is that app's is checked below)
  const hk = h < 0 ? "" : href.slice(h + 1).split("=")[0];
  const rawHash = h >= 0 && href.length - h - 1 <= RAW_MAX && Object.values(REGISTRY).some((r) => r.raw?.includes(hk));
  const long = href.length - qLen > HREF_MAX;
  if (long && !(rawHash && h - qLen <= HREF_MAX)) return null;
  let u;
  if (href[0] === "/") {
    if (href[1] === "/") return null;
    try { u = new URL(href, BASE); } catch (_) { return null; }
  } else {
    if (!/^https?:\/\//i.test(href)) return null;
    const own = origin ?? globalThis.location?.origin;
    if (!own) return null;
    try { u = new URL(href); } catch (_) { return null; }
    if (u.origin !== own) return null;
  }
  const path = canonicalHivePath(u.pathname), hash = u.hash.slice(1);
  if (path === "/" || path === "/index.html") {
    if (workspace && (hash === "files" || hash.startsWith("files="))) {
      const folder = hash === "files" ? null : filesFolder(hash.slice(6));
      return hash === "files" || folder ? { kind: "tab", tab: "workspace", tool: "files", folder } : null;
    }
    if (workspace && (!hash || hash === "workspace" || hash.startsWith("workspace=") && arg1(hash.slice(10)))) return { kind: "tab", tab: "workspace", arg: !hash || hash === "workspace" ? null : arg1(hash.slice(10)) };
    if (hash === "apps") return { kind: "tab", tab: "apps", arg: null };
    if (/^settings(?:=[\w-]{1,31})?$/.test(hash)) return { kind: "tab", tab: "you", arg: hash.replace("=", "-") };
    if (hash === "you" || hash.startsWith("you=")) return { kind: "tab", tab: "you", arg: arg1(hash.slice(4)) };
    return { kind: "tab", tab: "today", arg: null };
  }
  if (!roof) return null;
  for (const r of Object.values(REGISTRY)) {
    if (r.skip?.paths?.some((p) => path.startsWith(p))) return null;
    if (path !== r.path && path !== r.path + "index.html") continue;
    if (!isOn(roof, r.app)) return null;
    if (r.skip?.query?.some((n) => u.searchParams.has(n))) return null;
    const eq = hash.indexOf("=");
    const raw = eq < 0 ? hash : hash.slice(0, eq);
    const ids = r.sections.map((s) => s[0]);
    const section = ids.includes(raw) ? raw : Object.hasOwn(r.aliases, raw) ? r.aliases[raw] : null;
    const key = section ? raw : ids[0];
    const arg = section && eq >= 0 ? (r.app === "weather" ? arg1 : r.app === "hive" ? ({ conversations: hiveArgIn, runs: hiveRunReference, tasks: value => hiveRunReference(value) || argIn(value) })[key] || argIn : argIn)(hash.slice(eq + 1)) : null;
    const query = u.search.length <= QUERY_MAX ? u.search : "";
    const raws = !!section && !!r.raw?.includes(raw);
    if (long && !raws) return null;
    const out = { kind: "app", app: r.app, section: section || ids[0], key, arg, query };
    if (raws) out.hash = hash;
    return out;
  }
  return null;
}

// format(route) → path. Tabs: "/", "/#apps", "/#you", "/#you=<arg>". Apps: the app's path for its first section with no
// key ("/weather/"), "/weather/#<key>" otherwise, "/weather/#<key>=<arg>" with an arg. Never a query (so the address is
// tidied of ?lat…&name=… once a deep link is shown, D6). Anything unknown → "/".
//   kind may be left out: a route with `app` is an app route, else one with `tab` a tab route.
//   section: one of the app's section ids; left out (or not one), it's the key's section, else the first.
//   key: used only when it belongs to the section (the section itself, or an alias of it: day → days, settings → now);
//     a key of another section (a spread route whose section was changed) is dropped, and its arg with it, and the
//     address is the section's own. With no key, the key is the section and an arg goes with it.
//   So the frame's calls are:
//     D6 tidy after a deep link is shown:  format({ app, section })                → "/weather/#days"
//     fw.nav.section(id, { arg }):         format({ app, section: id, arg })       → "/weather/#radar", "/weather/#days=<arg>"
//     fw.nav.href(key, arg):               format({ app, key, arg })               → "/weather/#day=2026-11-03"
//     a spread route, section changed:     format({ ...route, section: "radar" })  → "/weather/#radar" (key day, arg dropped)
export function format(route) {
  if (!route || typeof route !== "object") return "/";
  const kind = route.kind ?? (route.app != null ? "app" : route.tab != null ? "tab" : null);
  if (kind === "tab") {
    if (route.tab === "workspace" && route.tool === "files") { const folder = filesFolder(route.folder); return folder ? `/#files=${folder}` : "/#files"; }
    if (route.tab === "apps") return "/#apps";
    if (route.tab === "you" || route.tab === "workspace") {
      const arg = arg1(route.arg);
      if (route.tab === "you" && /^settings(?:-|$)/.test(arg)) return "/#" + arg.replace("-", "=");
      return "/#" + route.tab + (arg ? "=" + arg : "");
    }
    return "/";
  }
  const app = canonicalAppId(route.app);
  const r = kind === "app" && typeof app === "string" && Object.hasOwn(REGISTRY, app) ? REGISTRY[app] : null;
  if (!r) return "/";
  const ids = r.sections.map((s) => s[0]);
  const sectionOf = (k) => (typeof k !== "string" ? null : ids.includes(k) ? k : Object.hasOwn(r.aliases, k) ? r.aliases[k] : null);
  const section = ids.includes(route.section) ? route.section : sectionOf(route.key) || ids[0];
  const hasKey = route.key != null;
  const fits = hasKey && sectionOf(route.key) === section;
  const key = fits ? route.key : section;
  const a = fits || !hasKey ? (r.app === "weather" ? arg1 : r.app === "hive" ? ({ conversations: hiveReference, runs: hiveRunReference, tasks: hiveTaskReference })[key] || argOf : argOf)(route.arg) : null;
  // Personal screens have their own bookmarkable paths and share one top-level tab.
  if (app === "fitness" && key === "you" && r.stay.includes(a) && a !== "you") return r.path + "#" + a;
  if (a) return `${r.path}#${key}=${a}`;
  return key === ids[0] ? r.path : `${r.path}#${key}`;
}

// owns(path, { roof, origin }): the framework draws this address in-page. Callers pass roof: session.hub ? session.apps : false.
export const owns = (path, opts = {}) => parse(path, opts) !== null;

// Only opaque IDs and curated source/view enums may accompany a Files history
// entry. Names, queries, resources and signed URLs remain in the account service.
export function safeFilesLocation(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (value.kind === "apps") {
    if (value.app != null && !Object.hasOwn(REGISTRY, value.app) || value.category != null && !["routes", "workouts", "images", "audio", "documents"].includes(value.category)) return null;
    return { kind: "apps", app: value.app || null, ...(value.category ? { category: value.category } : {}) };
  }
  if (value.kind !== undefined && value.kind !== "drive" || value.folderId != null && !filesFolder(value.folderId) || value.view != null && !["folder", "recent", "trash", "favourites"].includes(value.view)) return null;
  return { kind: "drive", folderId: value.view && value.view !== "folder" ? null : value.folderId || null, view: value.view || "folder" };
}
