import { runHiveScheduled } from "./hive-scheduler.js";
import { executeScheduledHive } from "./hive-chat.js";
import { reconcileCodingBackground } from "./hive-coding.js";
import { hiveIncidentDesk, runHiveIncidentRepairs } from "./hive-incidents.js";
import { runDueHiveAnswers } from "./hive-run-coordinator.js";
import { runTimelineStorage } from "./hive-run-timeline.js";
import { parallelResearchStorage } from "./hive-parallel-research.js";
import { storageStatus, upgradeReleasedStorage } from "./hive-store.js";
import { hive } from "./hive.js";
import { canonicalHiveRequest, fetchHiveAccount, hiveEnvironment } from "./hive-compat.js";
import { threadStorageReady } from "./hive-thread.js";
import { rideReceiptStorageReady } from "./hive-ride-receipts.js";
// InFlite Today, at inflite.ai: its page and files come from today/public (the assets); only /api/* and /version run
// this Worker. It keeps nothing of its own: every /api/* request is checked here, then passed on with the account's
// cookie to account.inflite.ai/api/account/today/* (the georgefarrowgreen repo's functions/_todayapp.js), and its answer
// passed back. /version says which Today is deployed, for InFlite's updater (IFL.updates) and the account's About sheet.
// And InFlite as one window (Today First): Chats, Weather, Fitness and Markets as pages of this site (/chats/,
// /weather/, /fitness/, /markets/: the hub, today/src/hub.js), and Mail in a frame at /mail/ (today/src/mailhost.js);
// wrangler.toml sends those paths here before the assets.
import { assetBuild } from "../../shared/asset-build.js";
import { sameOriginAPI, sameOriginPost } from "../../shared/browser-origin.js";
import { ask, setCookies } from "./account.js";
import { appFetch } from "./apps.js";
import { isHubPath, hub } from "./hub.js";
import { mailPage } from "./mailhost.js";
import { bodyUpTo } from "./body.js";
import { renderNotFound, withLocalNotFound } from "./not-found.js";
import { isFilesAPI, filesAPI } from "./files.js";
import { organiseAPI, organisePage } from './organise.js';
import {securityAPI} from './security.js';
import { systemAPI } from "./system.js";
import { workspacesAPI } from "./workspaces.js";
import { contact } from "./contact.js";
import { londonWeather } from "./london-weather.js";
import { isExtraPath, extraApp } from "./extra-apps.js";
import { isIdentityPath, identity } from "./identity.js";
import { roofPage, usesLocalMailFixture } from "./roof.js";

// Today's API, each route as the account has it: its path there, how long it's waited for, and whether the account's
// Set-Cookie comes back with it (signing in, its renewal, signing out: never anywhere else)
const ROUTES = {
  "GET /api/session": { path: "today/me", timeout: 8000, cookies: true, view: true },
  "POST /api/notification-state": { path: "today/notification-state", timeout: 3500 },
  "GET /api/notification-session": { path: "today/notification-session", timeout: 3500 },
  // (who and the day in one trip, as the page opens where someone was signed in last time: { view, cards })
  "GET /api/boot": { path: "today/boot", timeout: 12000, cookies: true, boot: true },
  "POST /api/auth/handback": { path: "today/handback", timeout: 8000, cookies: true, view: true },
  "POST /api/logout": { path: "today/signout", timeout: 8000, cookies: true },
  "GET /api/today": { path: "today/cards", timeout: 12000 },
  "PUT /api/prefs": { path: "today/prefs", timeout: 8000 },
  "GET /api/morning": { path: "today/morning", timeout: 12000 },
  "PUT /api/morning": { path: "today/morning", timeout: 12000 },
  "POST /api/morning/try": { path: "today/morning/try", timeout: 15000 },
  "GET /api/push/key": { path: "today/push-key", timeout: 8000 },
  "POST /api/push": { path: "today/push", timeout: 8000 },
  "POST /api/push/move": { path: "today/push-move", timeout: 8000 },
  "DELETE /api/push": { path: "today/push", timeout: 8000 },
  "POST /api/account-link": { path: "today/account-link", timeout: 8000 },
  "GET /api/avatar": { path: "today/avatar", timeout: 8000, image: true },
  // (Today First's: acts and their Undo, the rules they're done by, notifications and devices, from You)
  "POST /api/act": { path: "today/act", timeout: 8000 },
  "POST /api/act/undo": { path: "today/act/undo", timeout: 8000 },
  // (today's session rested or moved to tomorrow from Today's Fitness card, in Fitness's own plan)
  "POST /api/plan": { path: "today/plan", timeout: 8000 },
  "GET /api/rules": { path: "today/rules", timeout: 8000 },
  "PUT /api/rules": { path: "today/rules", timeout: 8000 },
  "GET /api/notify": { path: "today/notify", timeout: 8000 },
  "PATCH /api/notify": { path: "today/notify", timeout: 8000 },
  "POST /api/device": { path: "today/device", timeout: 8000 },
  "DELETE /api/device": { path: "today/device", timeout: 8000 },
  "GET /api/devices": { path: "today/devices", timeout: 8000 },
  "DELETE /api/devices": { path: "today/devices", timeout: 8000 },
  // (Mail on Your Day: a booking from Mail hidden, Today's Hide, once its Undo's had its time)
  "POST /api/mail/hide": { path: "today/mail/hide", timeout: 8000 },
  // (and one hidden put back, Today's Put back in the trip)
  "POST /api/mail/unhide": { path: "today/mail/unhide", timeout: 8000 },
};
const PATHS = new Set(Object.keys(ROUTES).map((k) => k.split(" ")[1]));
// (the only parts of an address passed on: never a push endpoint, which goes only in a body, as an address ends up in logs)
const QUERY = ["only", "with", "device", "id", "v"];
const MAX_BODY = 64 * 1024;

const SAID = {
  notToday: "That request didn’t come from Today.",
  header: "Missing request header",
  down: "Couldn’t reach your InFlite account. Try again in a moment.",
  wrong: "Something went wrong. Try again.",
};

// what every answer of the API carries: never kept, never sniffed as anything but what it says, never framed, never
// read by another site
const SAFE = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...SAFE } });
const refuse = (status, error) => json({ error }, status);

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/hive/api/internal/incidents") return hiveIncidentDesk(request, env);
    if (url.pathname === "/hive" || url.pathname.startsWith("/hive/")) {
      if (["GET", "HEAD"].includes(request.method)) {
        if (url.pathname === "/hive" || ["/hive/", "/hive/index.html"].includes(url.pathname) && url.searchParams.has("conversation")) {
          const id = url.searchParams.get("conversation"), fragment = /^(?:[A-Za-z0-9_-]{1,40}|legacy-(?:[a-f0-9]{2}){1,60}-(?:research|developer|personal|fitness|tasks))$/.test(id || "") ? "#conversations=" + id : url.hash;
          return new Response(null, { status: 302, headers: { Location: "/hive/" + fragment, "Cache-Control": "no-store" } });
        }
        if (["/hive/", "/hive/index.html"].includes(url.pathname)) return roofPage(request, env);
        if (url.pathname === "/hive/version") {
          const release = { build: await hiveBuild(env, request), min: null };
          const check = url.searchParams.get("check");
          if (check === "runs") release.runsReady = await runTimelineStorage(env);
          if (check === "parallel") release.parallelReady = await parallelResearchStorage(env);
          if (check === "thread") {
            const { schemaVersion } = await storageStatus(env);
            const [thread, receipts] = await Promise.all([threadStorageReady(env, schemaVersion), rideReceiptStorageReady(env, schemaVersion)]);
            release.threadReady = thread && receipts;
          }
          return json(release);
        }
        if (/^\/hive\/(?:roof|assets)\/[a-z0-9._/-]+\.(?:js|css)$/.test(url.pathname)) return env.ASSETS.fetch(request);
        if (/^\/hive\/assets\/routines\/[a-z]+\.svg$/.test(url.pathname)) return env.ASSETS.fetch(request);
      }
      return hive(request, env, { ctx });
    }
    if (url.origin === "https://os.inflite.ai" && ["GET", "HEAD"].includes(request.method)) {
      const publicPage = /^\/(about|contact)(?:\/(?:index\.html)?)?$/.exec(url.pathname);
      if (publicPage) return Response.redirect("https://inflite.ai/" + publicPage[1] + "/", 301);
    }
    if (url.pathname === "/_errors/404" && ["GET", "HEAD"].includes(request.method)) {
      try { return await renderNotFound(request, env); }
      catch { return new Response(request.method === "HEAD" ? null : "Not found.", { status: 404, headers: SAFE }); }
    }
    if (usesLocalMailFixture(env) && ["/", "/index.html"].includes(url.pathname) && ["GET", "HEAD"].includes(request.method)) return roofPage(request, env);
    if (url.pathname === "/version" && request.method === "GET") return version(env, request);
    if (/^\/(calendar|notes|people)(?:\/|$)/.test(url.pathname)) return organisePage(request,env);
    if (isIdentityPath(url.pathname)) return identity(request, env);
    if (isExtraPath(url.pathname)) return extraApp(request, env);
    const hubbed = isHubPath(url.pathname), mail = url.pathname === "/mail" || url.pathname.startsWith("/mail/");
    if (!hubbed && !mail && !url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      if (hubbed) return await hub(request, env, ctx);
      if (mail) return await mailPage(request, env);
      if (url.pathname === "/api/contact") return await contact(request, env);
      if (url.pathname === "/api/about/weather") {
        if (request.method !== "GET") return refuse(405, "Use GET to read London weather.");
        const forecast = await londonWeather(request, ctx);
        return forecast ? json(forecast) : refuse(503, "London weather is unavailable.");
      }
      if (isFilesAPI(url.pathname)) return await filesAPI(request, env);
      if (url.pathname.startsWith("/api/security/")) return await securityAPI(request,env);
      if (url.pathname.startsWith("/api/organise/")) return await organiseAPI(request,env);
      if (url.pathname.startsWith("/api/system/")) return await systemAPI(request,env);
      if (url.pathname === "/api/workspaces") return await workspacesAPI(request, env);
      if (url.pathname === "/api/bugs") return await bugReport(request, env);
      if (url.pathname === "/api/vitals") return await vitals(request, env, ctx);
      if (url.pathname === "/api/status-banner") return await statusBanner(request, env, url);
      return await api(request, env, url);
    } catch (err) {
      if (request.signal.aborted) return refuse(499, "Request cancelled.");
      console.error("today request failed");
      // (words only: never what went wrong inside)
      return refuse(500, SAID.wrong);
    }
  },
};

// A bug report, from the window the shared menu shows when something breaks here (Today, or a section of the hub): passed
// on to the account's address, where every app's are kept (the georgefarrowgreen repo's functions/_bugs.js). From this
// site's own pages only, a few kilobytes at most.
// (status.inflite.ai's banner for the app open here, as the shared menu asks for it: the account's address answers,
// the georgefarrowgreen repo's functions/_status.js; none where it can't be asked)
async function statusBanner(request, env, url) {
  if (request.method !== "GET") return refuse(405, "Today doesn’t do that.");
  const query = new URLSearchParams({ app: String(url.searchParams.get("app") || "hub").replace(/[^a-z]/g, "").slice(0, 20) || "hub" });
  const res = await ask(env, request, { path: "status-banner", query, timeout: 5000 });
  const ok = res && res.ok;
  if (!ok) res?.body?.cancel().catch(() => {});
  if (ok) {
    try {
      const text = await bodyUpTo(res, 32 * 1024, {signal:AbortSignal.any([request.signal, AbortSignal.timeout(5000)])});
      if (text) return json(JSON.parse(text));
    } catch {}
  }
  return json({banner:null});
}

async function bugReport(request, env) {
  if (request.method !== "POST") return refuse(405, "Today doesn’t do that.");
  if (!sameOriginPost(request)) return refuse(403, SAID.notToday);
  let body;
  try { body = await bodyUpTo(request, 3 * 12000); }
  catch { return refuse(request.signal.aborted ? 499 : 400, "The report could not be read."); }
  if (body === null || body.length > 12000) return refuse(413, "That’s too much to send.");
  const res = await ask(env, request, { method: "POST", path: "bugs", body, timeout: 8000 });
  if (!res) return refuse(request.signal.aborted ? 499 : 502, "The report couldn’t be sent just now.");
  try {
    const text = await bodyUpTo(res, 32 * 1024, {signal:AbortSignal.any([request.signal, AbortSignal.timeout(8000)])});
    if (text && (res.status < 300 || res.status >= 400)) return json(JSON.parse(text), res.status);
  } catch {}
  return refuse(request.signal.aborted ? 499 : 502, "The report couldn’t be sent just now.");
}

// How fast the page was on this device, numbers only, from the shared menu as the page is left: passed on to the account
// (functions/_vitals.js), never waited on by the page (a beacon), nothing kept here
async function vitals(request, env, ctx) {
  const none = (status = 204) => new Response(null, { status, headers: { ...SAFE } });
  if (request.method !== "POST") return none(405);
  if (!sameOriginPost(request)) return none(403);
  let body;
  try { body = await bodyUpTo(request, 600); }
  catch { return none(request.signal.aborted ? 499 : 400); }
  if (body === null) return none(413);
  const go = ask(env, request, { method: "POST", path: "vitals", body, timeout: 5000 }).then(res => res?.body?.cancel()).catch(() => null);
  if (ctx?.waitUntil) ctx.waitUntil(go); else await go;
  return none();
}

async function api(request, env, url) {
  const method = request.method, read = method === "GET" || method === "HEAD";

  // Same-site pages elsewhere on inflite.ai carry the account's cookie too, so only Today's own pages are answered: a
  // GET from its own page, or one typed or opened from the Home Screen (none); anything else only from its own page.
  if (!sameOriginAPI(request, url.origin)) {
    // An older client can supply a stale Origin for its anonymous Today cards.
    // Pass only the credential-free same-origin read to the account adapter.
    const anonymousCards = method === "GET" && url.pathname === "/api/today" &&
      request.headers.get("Sec-Fetch-Site") === "same-origin" &&
      !request.headers.has("Cookie") && !request.headers.has("Authorization");
    if (!anonymousCards) return refuse(403, SAID.notToday);
  }
  if (!read) {
    // (a custom header, which a browser won't send to another site without asking it first: CSRF protection, as Mail's)
    if (request.headers.get("X-Inflite") !== "1") return refuse(403, SAID.header);
  }

  const route = ROUTES[`${method} ${url.pathname}`];
  if (!route) return PATHS.has(url.pathname) ? refuse(405, "Today doesn’t do that.") : refuse(404, "Not found.");

  let body = null;
  if (!read) {
    try { body = await bodyUpTo(request, MAX_BODY); }
    catch { return refuse(request.signal.aborted ? 499 : 400, "The request could not be read."); }
    if (body === null) return refuse(413, "That’s too much to send.");
    if (!body) body = "{}";
  }
  const query = new URLSearchParams();
  for (const k of QUERY) for (const v of url.searchParams.getAll(k)) query.append(k, v);
  const launch = url.searchParams.get("launch");
  if ((route.path === "today/me" || route.path === "today/cards") && /^[a-f0-9-]{36}$/.test(launch || "")) query.set("launch", launch);
  const cardRev = url.searchParams.get("cardRev");
  if (route.path === "today/cards" && cardRev && cardRev.length <= 240) query.set("cardRev", cardRev);

  // (tests only: the moment of the day to work it out at, passed on where this Worker's TEST_AT says so, never in production)
  const at = env.TEST_AT === "1" ? request.headers.get("X-Today-At") : null;
  const headers = at && /^\d{13}$/.test(at) ? { "X-Today-At": at } : null;
  const res = await ask(env, request, { method, path: route.path, query, body, timeout: route.timeout, accept: route.image ? "image/*" : "application/json", headers });
  if (route.image) return picture(res);
  if (!res || (res.status >= 300 && res.status < 400)) {
    res?.body?.cancel().catch(() => {});
    return refuse(request.signal.aborted ? 499 : 502, SAID.down);
  }

  let data;
  try {
    const payload = await bodyUpTo(res, 4 * 1024 * 1024, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(route.timeout)]),
    });
    if (payload === null) return refuse(502, SAID.down);
    data = JSON.parse(payload);
  } catch {
    return refuse(request.signal.aborted ? 499 : 502, SAID.down);
  }
  let out;
  if (res.status >= 400) {
    // (the account's own words for what's wrong, and which field, as they are; nothing else of its answer)
    out = json({ error: typeof data?.error === "string" ? data.error : SAID.wrong, ...(typeof data?.field === "string" ? { field: data.field } : {}) }, res.status);
  } else {
    if (route.view && data && typeof data === "object" && !Array.isArray(data)) data = { ...data, accountOrigin: env.ACCOUNT_ORIGIN };
    if (route.boot && data?.view && typeof data.view === "object") data = { ...data, view: { ...data.view, accountOrigin: env.ACCOUNT_ORIGIN } };
    out = json(data, res.status);
  }
  if (route.cookies) for (const c of setCookies(res)) out.headers.append("Set-Cookie", c);
  return out;
}

// Your header picture is account-dependent even with ?v=. Reauthorize every
// read so an HTTP cache cannot show the previous account's private image.
function picture(res) {
  const type = res?.headers.get("Content-Type") || "";
  if (!res?.ok || !/^image\//i.test(type)) {
    res?.body?.cancel().catch(() => {});
    return refuse(404, "No picture.");
  }
  return new Response(res.body, {
    headers: { "Content-Type": type, ...SAFE, "Cache-Control": "private, no-store" },
  });
}

// Which Today is deployed: the build number in its app.js (BUILD), read once per deployment of this Worker, so a page
// running older code (a copy kept by the phone, say) can tell it's behind
const appBuild = assetBuild("/app.js");
const hiveBuild = assetBuild("/hive/roof/module.js");
async function version(env, request) {
  return json({ build: await appBuild(env, request), min: null });
}

export default {
  async scheduled(controller, env, ctx) {
    env = hiveEnvironment(env);
    if (env.HIVE_ENABLED === "0") return;
    try { await upgradeReleasedStorage(env); }
    catch { console.warn(JSON.stringify({event:"hive_release_migration_failed"})); }
    if (!env.HIVE_VERIFY_KEY) return;
    const verifyAdmin = async owner => {
      try {
        const signal = AbortSignal.timeout(8000);
        const r = await fetchHiveAccount(env, "https://account.inflite.ai/api/hive-admin", {method:"POST",headers:{Authorization:"Bearer "+env.HIVE_VERIFY_KEY,"Content-Type":"application/json"},body:JSON.stringify({owner}),redirect:"manual",signal});
        if (!r.ok) { r.body?.cancel().catch(() => {}); return null; }
        const body = await bodyUpTo(r,4096,{signal});
        const result = body === null ? null : JSON.parse(body);
        return typeof result?.allowed === "boolean" ? result.allowed : null;
      } catch { return null; }
    };
    ctx.waitUntil(reconcileCodingBackground(env,{verifyAdmin}));
    ctx.waitUntil(runHiveIncidentRepairs(env).catch(() => console.warn(JSON.stringify({ event: "hive_incident_queue_unavailable" }))));
    ctx.waitUntil(runDueHiveAnswers(env,{verifyAdmin}));
    if (env.HIVE_AUTONOMY === "1") ctx.waitUntil(runHiveScheduled(env,{verifyAdmin,execute:args=>executeScheduledHive(env,args)}));
  },
  async fetch(request, env, ctx) {
    env = hiveEnvironment(env);
    const canonical = canonicalHiveRequest(request);
    const url = new URL(canonical.url);
    if (env.HIVE_ENABLED === "0" && /^\/hive(?:[/.]|$)/.test(url.pathname)) return refuse(404, "Not found.");
    if (canonical !== request && ["GET", "HEAD"].includes(request.method) && ["/hive", "/hive/", "/hive/index.html"].includes(url.pathname)) {
      return new Response(null, { status: 308, headers: { Location: "/hive/" + url.search + url.hash, "Cache-Control": "no-store" } });
    }
    return withLocalNotFound(canonical, env, await worker.fetch(canonical, env, ctx));
  },
};
