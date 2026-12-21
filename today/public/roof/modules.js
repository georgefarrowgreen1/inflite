// InFlite framework: loading, recovery and offline files. Full public contract: docs/framework-contract.md.
import { REGISTRY } from "./router.js";

const tries = {}, built = {}, kept = {}, watching = new WeakMap(), styles = new Map(), failedStyles = new WeakSet(), disposed = new WeakSet();
const released = () => new DOMException("Released", "AbortError");
const check = (signal) => { if (signal?.aborted) throw released(); };
// Dynamic imports cannot be stopped, but their callers can stop waiting. Their eventual result is still handled.
function until(work, ms, what, signal, optional = false) {
  return new Promise((ok, no) => {
    let done = false, timer;
    const finish = (fn, value) => { if (done) return; done = true; clearTimeout(timer); signal?.removeEventListener("abort", abort); fn(value); };
    const abort = () => finish(no, released());
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    if (ms && !done) timer = setTimeout(() => finish(optional ? ok : no, optional ? undefined : new Error(`${what} took too long`)), ms);
    Promise.resolve(work).then((x) => finish(ok, x), (e) => finish(no, e));
  });
}
function dispose(instance) {
  if (!instance || (typeof instance !== "object" && typeof instance !== "function") || disposed.has(instance)) return;
  disposed.add(instance);
  try { instance.unmount?.()?.catch?.((e) => console.error(e)); } catch (e) { console.error(e); }
}
const abs = (p) => new URL(p, location.origin).pathname;
// The build preload hinted an app's files at: a modulepreloaded file stays in the module map, so a new build by the
// first load reloads the page (StalePreload; at most once a minute an app) rather than run new files beside it.
const preloadedAt = {}, imported = new Set(), RELOADED = "ifl-preload-reload";
async function deployedBuild(app, signal) {
  try {
    const r = await until(fetch(`${REGISTRY[app].path}version`, { cache: "no-store", signal }), 3000, "", signal), b = r.ok && (await r.json())?.build;
    return typeof b === "string" || typeof b === "number" ? String(b) : null;
  } catch (_) { return null; }
}
function reloadedLately(app) {
  try { const [a, t] = (sessionStorage.getItem(RELOADED) || "").split(" "); return a === app && Date.now() - t < 60e3; } catch (_) { return true; }
}
const radarStyles = "/weather/roof/radar.css";
const openingStyles = route => route.css.filter(path => path !== radarStyles);

function hint(path, rel) {
  const href = abs(path);
  if (document.querySelector(`link[rel="${rel}"][href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = rel;
  if (rel === "preload") link.as = "style";
  link.href = href;
  document.head.append(link);
}

function hintEntry(route) {
  hint(route.entry, "modulepreload");
  for (const path of openingStyles(route)) hint(path, "preload");
}

function css(href) {
  if (styles.has(href)) return styles.get(href);
  const links = [...document.querySelectorAll(`link[rel=stylesheet][href="${href}"]`)];
  if (links.some((l) => l.dataset.loaded || l.sheet)) return Promise.resolve();
  let l = links.find((l) => !failedStyles.has(l));
  const owned = !l;
  if (owned) { l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; }
  const p = new Promise((ok, no) => {
    const finish = (error) => {
      clearTimeout(timer); l.removeEventListener("load", loaded); l.removeEventListener("error", failed);
      if (error) { failedStyles.add(l); if (owned) l.remove(); styles.delete(href); no(error); }
      else { l.dataset.loaded = "1"; ok(); }
    };
    const loaded = () => finish(), failed = () => finish(new Error(`Stylesheet did not load: ${href}`));
    const timer = setTimeout(() => finish(new Error(`Stylesheet took too long: ${href}`)), 5000);
    l.addEventListener("load", loaded); l.addEventListener("error", failed);
    if (owned) document.head.append(l);
  });
  styles.set(href, p);
  return p;
}
export { css as loadStyles };

export async function loadModule(app, F) {
  const R = REGISTRY[app];
  if (!R) throw new Error(`no module ${app}`);
  const fw = F.forModule(app), root = fw.screenEl.querySelector(`.m-${app}`);
  const n = tries[app] = (tries[app] || 0);
  let instance = null;
  try {
    check(fw.signal);
    const was = !imported.has(app) && Object.hasOwn(preloadedAt, app) && !reloadedLately(app) ? preloadedAt[app] : null;
    const deployed = was ? deployedBuild(app, fw.signal) : null;
    if (n === 0 && F.session.apps?.[app] === true) hint(R.entry, "modulepreload");
    await until(F.hubAgain?.(), 2000, "the hub", fw.signal, true);
    check(fw.signal);
    const s = F.session;
    if (!s.apps?.[app]) throw new Error(`the hub or the roof is off (${app}'s switch)`);
    if (was) {
      const now = await deployed;
      check(fw.signal);
      if (now && now !== was) {
        F.stale = true;
        try { sessionStorage.setItem(RELOADED, `${app} ${Date.now()}`); } catch (_) {}
        throw Object.assign(new Error(`${app}: build ${now} went out after its files were preloaded at ${was}`), { name: "StalePreload" });
      }
    }
    // Code and styles are independent once the app switch is confirmed. Fetch
    // them together; mounting still waits for both and the same lifetime checks.
    const [m] = await Promise.all([
      until(import(n ? `${R.entry}?retry=${n}` : R.entry), 12e3, "the module", fw.signal),
      until(Promise.all(openingStyles(R).map(css)), 0, "the stylesheets", fw.signal),
    ]);
    imported.add(app);
    delete preloadedAt[app];
    // Older Weather modules still expect the framework to install this sheet.
    if (R.css.includes(radarStyles) && m?.deferRadarStyles !== true) await until(css(radarStyles), 0, "Radar’s stylesheet", fw.signal);
    check(fw.signal);
    if (m?.CONTRACT !== 1 || typeof m.mount !== "function") throw new Error(`${app}: contract ${m?.CONTRACT} isn't 1`);
    root.replaceChildren();
    const mounting = Promise.resolve(m.mount(root, fw)).then((value) => {
      if (fw.signal?.aborted) { dispose(value); throw released(); }
      return value;
    });
    instance = await until(mounting, 0, "the mount", fw.signal);
    check(fw.signal);
    if (!instance || typeof instance.show !== "function") throw new Error(`${app}: mount gave no instance`);
    if (!built[app]) {
      built[app] = 1;
      try { globalThis.IFL?.built?.(R.id || app, m.BUILD, m.NEWS, { name: R.name, icon: R.icon }); } catch (_) {}
    }
    tries[app] = 0;
    watchVersion(app, m.BUILD, F, { signal: fw.signal });
    loadConnector(app).then((c) => {
      if (fw.signal?.aborted) return;
      keepOffline(app, m.BUILD, c.files || [], { signal: fw.signal });
      const lazy = Array.isArray(c.lazy) ? c.lazy : [];
      const home = () => { try { return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches; } catch (_) { return false; } };
      if (lazy.length && home()) {
        const cancel = () => clearTimeout(timer);
        const timer = setTimeout(() => {
          fw.signal?.removeEventListener("abort", cancel);
          (globalThis.requestIdleCallback || ((f) => f()))(() => { if (!fw.signal?.aborted) keepOffline(app, m.BUILD, [...(c.files || []), ...lazy], { signal: fw.signal }); });
        }, 10e3);
        fw.signal?.addEventListener("abort", cancel, { once: true });
      }
    }, () => {});
    return { m, instance };
  } catch (e) {
    dispose(instance);
    if (fw.signal?.aborted || e?.name === "AbortError") throw released();
    if (e?.name === "StalePreload") throw e;
    tries[app] = n + 1;
    failed(app, F, root, n + 1);
    throw e;
  }
}

function failed(app, F, root, n) {
  const R = REGISTRY[app], ui = F.ui, links = F.session.links || {};
  const own = () => {
    const ln = R.link || app, host = location.hostname === "os.inflite.ai" ? "inflite.ai" : location.host.replace(/^next\./, ""), base = links[ln] || `${location.protocol}//${ln}.${host}`;
    location.assign(base.replace(/\/$/, "") + location.pathname.slice(R.path.length - 1) + location.search + location.hash);
  };
  const again = n > 1
    ? { label: "Reload", act: "reload", primary: true, run: () => location.reload() }
    : { label: "Try Again", act: "retry", primary: true, run: () => F.nav.go(location.pathname + location.search + location.hash, { replace: true }) };
  if(['calendar','notes','people','hive'].includes(app)){root.replaceChildren(ui.error({title:`${R.name} didn’t open`,body:'Try again to reopen this InFlite app.',acts:[again]}));return}
  root.replaceChildren(ui.error({ title: `${R.name} didn’t open`, body: `Try again, or open ${R.name} on its own.`, acts: [again, { label: `Open ${R.name} on Its Own`, act: "own", run: own }] }));
}

export async function loadConnector(app) {
  const R = REGISTRY[app];
  if (!R) throw new Error(`no module ${app}`);
  const m = await import(R.connector);
  return m.connector;
}

export async function loadService(app, F, { signal = F.signal } = {}) {
  const R = REGISTRY[app];
  if (!R?.service) throw new Error(`no service for ${app}`);
  check(signal);
  const ui = F.forModule(app), m = await until(import(R.service), 0, "the service", signal);
  check(signal); check(ui.signal);
  // Startup owns its abort handling; the frame also releases an eventual result after termination.
  return m.startService({ path: R.path, ui, signal, onStale: () => { if (!signal?.aborted && !ui.signal?.aborted) F.stale = true; } });
}

export function preload(app, { signal, current = () => true } = {}) {
  const route = REGISTRY[app];
  if (signal?.aborted || !current() || !route) return Promise.resolve(null);
  const first = !imported.has(app) && !Object.hasOwn(preloadedAt, app);
  return Promise.all([first ? deployedBuild(app, signal) : null, loadConnector(app).catch(() => null)]).then(([build, c]) => {
    if (signal?.aborted || !current()) return null;
    if (build && !imported.has(app) && !Object.hasOwn(preloadedAt, app)) preloadedAt[app] = build;
    hintEntry(route);
    if (!c) return null;
    // Only the entry and a few first-view helpers; never an entire app's lazy
    // graph, editors, maps or data. Real navigation owns the rest.
    const files = (c.preload || c.files || []).filter(f => f !== route.entry && /\.js$/.test(f));
    for (const path of [...new Set(files)].slice(0, 3)) hint(path, "modulepreload");
    return c;
  }, () => null);
}

export function watchVersion(app, build, F, { signal = F.signal } = {}) {
  if (signal?.aborted) return;
  const w = watching.get(F) || new Map();
  w.get(app)?.(); watching.set(F, w);
  let at = 0;
  const ask = async () => {
    if (signal?.aborted || document.visibilityState !== "visible" || Date.now() - at < 10 * 60e3) return;
    at = Date.now();
    const b = await deployedBuild(app, signal);
    if (!signal?.aborted && b && b !== String(build)) F.stale = true;
  };
  const off = F.on("visible", ask), drop = () => { off(); signal?.removeEventListener("abort", drop); if (w.get(app) === drop) w.delete(app); };
  w.set(app, drop); signal?.addEventListener("abort", drop, { once: true });
}

export function keepOffline(app, build, files, { signal } = {}) {
  const k = `${app}:${build}:${files.length}`, sw = navigator.serviceWorker;
  if (signal?.aborted || kept[k] || !sw?.getRegistration) return;
  kept[k] = 1;
  // (to the root worker itself, by its registration, never to whatever controls this page: that may be an app's old
  // worker still (Chat's at /chats/, retired, yet this document's until it's left), and the ask would go nowhere and the
  // module not open offline. No root worker active yet (the site's first visit): asked again at the next mount)
  sw.getRegistration("/").then((r) => { if (signal?.aborted) { delete kept[k]; return; } r.active.postMessage({ ifl: "keep", app, build, files: [...new Set(files.map(abs))] }); }).catch(() => { delete kept[k]; });
}
