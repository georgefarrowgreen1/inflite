// Mail's service worker: for notifications, and a copy of Mail's own files for when there's no network (below). Mail
// still always loads fresh: never any mail kept here.

// ---- Mail's own files, kept for when there's no network ----
// Always from the network while there is one (as Mail had them before this), each kept as it comes; only with no answer
// at all (or Mail's host failing) from what was kept last. So Mail opens on a train or a plane, says it's offline, and
// tries again by itself as the connection comes back, rather than the phone's "can't open the page". Only these files:
// never the API.
// (mail-app-2: the copies of "/" kept before this, which a message frame at /body/ may have taken the place of, dropped as
// this one takes over: below)
const SHELL = "mail-app-2";
const ENTRY_ASSET = /^\/assets\/[a-f0-9]{24}-app\.(?:css|js)$/;
const FILES = ["/", "/app.js", "/app.css", "/theme.js", "/manifest.webmanifest", "/icon.svg", "/inflite.svg", "/icon-180.png", "/icon-192.png", "/roof/contact-card.js", "/roof/mailsheets.css", "/orbs.js",
  "/wallpaper/wallpaper.js", "/wallpaper/bubbles.js", "/wallpaper/bubble-motion.js", "/wallpaper/bubble-surface.js", "/wallpaper/bubble-colours.js"];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  // (not waited on long: a worker that takes over late holds the updater up. The parts of the Mail just kept, after it)
  const kept = installShell().catch(() => {});
  e.waitUntil(Promise.race([kept, new Promise((ok) => setTimeout(ok, 8000))]));
});
// Keep the entry assets for this release and its predecessor. Old tabs may
// still ask for the preceding entry while a newly installed worker owns them.
async function installShell() {
  const cache = await caches.open(SHELL);
  const current = FILES.filter(path => ENTRY_ASSET.test(path));
  const metadata = "/entry-generations";
  let previous = [];
  if (current.length) {
    const saved = await cache.match(metadata).then(r => r?.json()).catch(() => null);
    if (Array.isArray(saved?.current)) {
      previous = current.every(path => saved.current.includes(path)) ? saved.previous || [] : saved.current;
    } else {
      // Upgrade an existing installation which kept just its page and entries.
      const page = await cache.match("/");
      const html = page ? await page.text() : "";
      previous = [...new Set(html.match(/\/assets\/[a-f0-9]{24}-app\.(?:css|js)/g) || [])];
      if (previous.every(path => current.includes(path))) {
        // Navigation can cache the new document before the new worker starts.
        // In that case recover the latest earlier entry of each type by cache order.
        const earlier = (await cache.keys()).map(key => new URL(key.url).pathname)
          .filter(path => ENTRY_ASSET.test(path) && !current.includes(path));
        previous = ["js", "css"].map(type => earlier.findLast(path => path.endsWith("." + type))).filter(Boolean);
      }
    }
  }
  // addAll is atomic. A failed download leaves the previous offline page
  // and both of its entry assets available.
  await cache.addAll(FILES);
  if (current.length) {
    await cache.put(metadata, Response.json({ current, previous }));
    const keep = new Set([...current, ...previous]);
    for (const request of await cache.keys()) {
      const path = new URL(request.url).pathname;
      if (ENTRY_ASSET.test(path) && !keep.has(path)) await cache.delete(request);
    }
  }
  const script = await cache.match("/app.js");
  if (script) await keepParts(await script.text(), 0);
}
// (the updater every app shares, about to load a new version: Mail's files are fetched afresh by the page itself, past
// the browser's copy, through here and kept as they come, so there's nothing more for this worker to do: IFL.updates)
self.addEventListener("message", (e) => { if (e.data?.ifl === "renew") e.ports[0]?.postMessage({ ifl: "renewed" }); });
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("mail-app-") && k !== SHELL) await caches.delete(k);
      await self.clients.claim();
    })()
  )
);
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin || u.pathname.startsWith("/api/")) return;
  // (a part of Mail's page, asked for as its Mail's: below)
  if (PART.test(u.pathname) && u.searchParams.get("b")) return e.respondWith(part(e, u));
  if (!u.search && ENTRY_ASSET.test(u.pathname)) {
    return e.respondWith(caches.open(SHELL).then(c => c.match(u.pathname)).catch(() => null)
      .then(kept => kept || fresh(e, u.pathname)));
  }
  // (Mail's one page, at / or /index.html, is kept as "/"; any other page opened here, a message's frame at /body/ (on
  // InFlite's page, One roof) or a file at /api/, is the network's alone: never kept in its place, never answered with it)
  const key = r.mode === "navigate" ? (u.pathname === "/" || u.pathname === "/index.html" ? "/" : null) : FILES.includes(u.pathname) && !u.search ? u.pathname : null;
  if (key) e.respondWith(fresh(e, key));
});
async function fresh(e, key) {
  const kept = () => caches.open(SHELL).then((c) => c.match(key)).catch(() => null);
  let res;
  try {
    res = await fetch(e.request);
  } catch (err) {
    const k = await kept();
    if (k) return k;
    throw err;
  }
  if (res.ok && res.type === "basic") {
    const copy = res.clone();
    // (Mail's script, as it comes: its Mail's parts kept with it, below)
    const script = key === "/app.js" ? res.clone() : null;
    const keep = caches.open(SHELL).then((c) => c.put(key, copy)).catch(() => {});
    // (waited for where the browser lets a fetch's event be, this late; where it won't, it's kept all the same, and the
    // page still comes: never a page that fails to load for want of a copy)
    try {
      e.waitUntil(keep);
      if (script) e.waitUntil(script.text().then((t) => keepParts(t, 6000)).catch(() => {}));
    } catch {}
  } else if (res.status >= 500) return (await kept()) || res;
  return res;
}

// ---- Mail's later parts, kept by the Mail they're for ----
// Mail's page loads what's used later (the compose sheet, the viewer, search's help, Settings and the sheets used now
// and then) the first time it's needed, as /parts/<name>.js?b=<its BUILD> (app.js part()). Each is kept here under that
// address, apart from any other Mail's, and given from here first: so a page is only ever given its own Mail's parts
// (one still open as a new Mail's deployed, its own, kept; Mail's Worker turns it away from the new ones), and a part
// opens offline once Mail has opened online. They're kept as Mail's script is: each time app.js comes from the network
// and isn't the one kept, its Mail's parts are fetched too (all again, if it's the same Mail changed), a few seconds on,
// out of the way of Mail opening; those of any Mail but it and the one before it go. (The demo's only as it's used.)
const PART = /^\/parts\/[\w-]+\.js$/;
const PARTS = ["/parts/compose.js", "/parts/viewer.js", "/parts/search.js", "/parts/sheets.js", "/parts/spot.js"];
const PARTS_KEPT = "/parts/kept";
const partKey = (path, b) => `${path}?b=${encodeURIComponent(b)}`;
async function part(e, u) {
  const key = partKey(u.pathname, u.searchParams.get("b"));
  const c = await caches.open(SHELL).catch(() => null);
  const kept = await c?.match(key).catch(() => null);
  if (kept) return kept;
  const res = await fetch(e.request);
  if (res.ok && res.type === "basic" && c) {
    const copy = res.clone();
    try {
      e.waitUntil(c.put(key, copy).catch(() => {}));
    } catch {}
  }
  return res;
}
// (a short sum of a file, to tell it's changed)
const sum = (t) => {
  let x = 2166136261;
  for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619);
  return (x >>> 0).toString(36) + t.length.toString(36);
};
async function keepParts(script, after) {
  const b = /\bconst BUILD = "([\d.]+)"/.exec(script)?.[1];
  if (!b) return;
  const c = await caches.open(SHELL);
  const was = await c.match(PARTS_KEPT).then((r) => (r ? r.json() : {})).catch(() => ({}));
  const h = sum(script), again = was.b === b && was.h !== h;
  const missing = [];
  for (const p of PARTS) if (again || !(await c.match(partKey(p, b)))) missing.push(p);
  if (!missing.length && was.b === b) return;
  if (after) await new Promise((ok) => setTimeout(ok, after));
  for (const p of missing) {
    const r = await fetch(partKey(p, b), { cache: "no-cache", credentials: "same-origin" }).catch(() => null);
    // (turned away: another Mail's deployed since, whose script brings its own)
    if (r?.status === 409) return;
    if (r?.ok && r.type === "basic") await c.put(partKey(p, b), r);
  }
  const prev = was.b && was.b !== b ? was.b : was.prev || null;
  await c.put(PARTS_KEPT, new Response(JSON.stringify({ b, h, prev }), { headers: { "Content-Type": "application/json" } }));
  for (const k of await c.keys()) {
    const u = new URL(k.url);
    if (PART.test(u.pathname) && ![b, prev].includes(u.searchParams.get("b"))) await c.delete(k);
  }
}

// The browser renewed this device's subscription: the new one kept in its place, so notices carry on without Mail
// being opened first
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(
    (async () => {
      const post = (path, body) =>
        fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-Inflite": "1" }, body: JSON.stringify(body) });
      let sub = e.newSubscription;
      if (!sub) {
        const keyResponse = await fetch("/api/push/key", { credentials: "same-origin", cache: "no-store" });
        if (!keyResponse.ok) return;
        const { key } = await keyResponse.json();
        const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((key.length + 3) % 4));
        sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
      }
      const registered = await post("/api/push/subscribe", sub.toJSON());
      if (!registered.ok) return;
      const confirmation = await registered.json();
      if (confirmation?.ok !== true) return;
      if (e.oldSubscription?.endpoint && e.oldSubscription.endpoint !== sub.endpoint) await post("/api/push/unsubscribe", { endpoint: e.oldSubscription.endpoint });
    })().catch(() => {})
  );
});

const NOTICE_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const THREAD_ID = /^[\w-]{1,64}$/;

async function loadNotice(payload, signal) {
  const options = { credentials: "same-origin", cache: "no-store", redirect: "error", signal };
  const session = await fetch("/api/session", options);
  if (!session.ok) return null;
  const { access } = await session.json();
  if (access === "signin" || access === "notadmin") return { signedOut: true };
  if (access !== "ok") return null;
  if (NOTICE_ID.test(payload?.notice || "")) {
    const response = await fetch(`/api/push/notice/${payload.notice}`, options);
    return response.ok ? response.json() : null;
  }
  // Accept notices already queued by the previous deployment after the same access check.
  const thread = /^\/#thread=([\w-]{1,64})$/.exec(payload?.url || "")?.[1];
  return thread ? { thread, title: payload.title, body: payload.body, badge: payload.badge } : null;
}

self.addEventListener("push", (e) => {
  let payload;
  try { payload = e.data?.json(); } catch {}
  e.waitUntil(notify(payload));
});

async function notify(payload) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => { controller.abort(); resolve(null); }, 5000);
  });
  const notice = await Promise.race([loadNotice(payload, controller.signal).catch(() => null), deadline]);
  clearTimeout(timer);
  const { thread, title, body, badge } = notice || {};
  if (typeof thread !== "string" || !THREAD_ID.test(thread) || typeof title !== "string" || typeof body !== "string") {
    const shown = self.registration.showNotification("Mail", {
      body: notice?.signedOut ? "Sign in to receive Mail notifications on this device." : "Open Mail to see your notifications.",
      tag: "mail", icon: "/icon-192.png", data: { url: "/" },
    });
    const clear = self.navigator.clearAppBadge?.().catch(() => {});
    const unsubscribe = notice?.signedOut && self.registration.pushManager.getSubscription().then((s) => s?.unsubscribe()).catch(() => {});
    return Promise.all([shown, clear, unsubscribe]);
  }
  const updateBadge = Number.isSafeInteger(badge) && badge >= 0
    ? (badge ? self.navigator.setAppBadge?.(badge) : self.navigator.clearAppBadge?.())?.catch(() => {})
    : null;
  return Promise.all([
    self.registration.showNotification(title || "Mail", {
      body,
      tag: thread,
      renotify: true,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: `/#thread=${thread}`, thread },
      actions: [
        { action: "reply", title: "Reply" },
        { action: "done", title: "Done" },
        { action: "later", title: "Later Today" },
      ],
    }),
    updateBadge,
  ]);
}

// A button on a notice: Done or Later, done here, with Mail left closed; Reply opens Mail at the reply
async function act(thread, body) {
  const r = await fetch(`/api/threads/${encodeURIComponent(thread)}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-Inflite": "1" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${r.status}`);
  const c = await fetch("/api/counts", { credentials: "same-origin" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const n = c?.inbox?.unread;
  if (typeof n === "number" && self.navigator.setAppBadge) await (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(() => {});
}

// (Later Today: three hours on, on the half hour)
const laterToday = () => Math.ceil((Date.now() + 3 * 3600000) / 1800000) * 1800000;

// A notification tapped: Mail, open on its conversation (the open window if there is one)
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const { thread } = e.notification.data || {};
  if (thread && (e.action === "done" || e.action === "later")) {
    e.waitUntil(
      act(thread, e.action === "done" ? { action: "done" } : { action: "snooze", until: laterToday() }).catch(() =>
        // (couldn't, say signed out: open Mail on it instead)
        openMail(new URL(e.notification.data.url, self.location.origin).href)
      )
    );
    return;
  }
  let url = new URL(e.notification.data?.url || "/", self.location.origin).href;
  // (only ever Mail's own pages)
  if (!url.startsWith(self.location.origin + "/")) url = self.location.origin + "/";
  if (e.action === "reply") url += "&reply=1";
  e.waitUntil(openMail(url));
});

// (a window of Mail's, never a message's frame at /body/ on InFlite's page, which doesn't listen. Mail's whole page framed
// at InFlite's /mail/ (milestone 1, the way Mail opens there while its switch is off) is Mail's and listens: told, as
// before. A window of its own first; with none at all, a new window)
async function openMail(url) {
  const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const mine = wins.filter((w) => {
    const u = new URL(w.url);
    return u.origin === self.location.origin && !(w.frameType === "nested" && u.pathname.startsWith("/body/"));
  });
  const win = mine.find((w) => w.frameType !== "nested") || mine[0];
  if (win) {
    await win.focus();
    win.postMessage({ open: url });
    return;
  }
  await self.clients.openWindow(url);
}
