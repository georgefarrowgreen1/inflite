import { packs, model, maxInput, sizeOf, reviewLocalAnswer, usesWasm } from "./local-model.js";
import { stateOf, entry, stale, exclusive, removed, cacheName, touch } from "./local-storage.js";
import { builtIn, modes, routeLocal } from "./local-router.js";

const errors = {
  storage: "There isn’t enough browser storage. Free up space and try again.",
  download: "The download stopped. Check your connection and try again. Complete parts are saved.",
  missing: "The browser removed part of this download. Please download it again.",
  integrity: "The files failed verification and were removed. Download again to continue.",
  busy: "Another tab is using this tool. Try again in a moment.",
  long: "Try a shorter passage. This one is too long for the tool.",
  incomplete: "Hive couldn’t finish this passage. Try a shorter selection.",
  changed: "A suggestion may have changed a detail. It was discarded. Try a shorter selection.",
  engine: "The tool couldn’t load. Check your connection or free up device memory.",
  remove: "Check your browser storage settings and try again.",
  timeout: "Hive Local stopped waiting. Try a shorter passage or free up device memory.",
  calculation: "Enter two numbers with +, −, × or ÷. Check that the result is in range.",
  app: "Name one InFlite app, such as “Open Fitness”.",
};
const reviews = {
  spelling: "British English suggestions. Check names, contractions and context before changing your text.",
  tone: "An estimate based on wording. Humour and context can change the meaning.",
  search: "Closest sentences from your text. Check the original for context.",
  highlights: "Selected sentences in their original order. Important details may be missing.",
};
const options = { enabled: true, cleanup: false };
const available = Object.values(packs);
const settingsKey = "inflite-hive-local-preferences";

export function mountLocalTool(root, { signal, draft, confirmRemove, openApp, request = "", manage = false }) {
  const el = id => root.querySelector("#local-" + id);
  const text = el("text"), output = el("output"), mode = el("mode"), query = el("query");
  const listen = (target, event, action) => target.addEventListener(event, action, { signal });
  const capable = !!(window.isSecureContext && window.Worker && navigator.locks && window.caches);
  const prefs = { ...options }, states = {};
  let phase = "checking", library = manage, pending, afterInstall, operation, engine, loaded, idle, path;
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey));
    for (const key of Object.keys(prefs)) if (typeof saved?.[key] === "boolean") prefs[key] = saved[key];
  } catch {}
  function release() {
    clearTimeout(idle);
    engine?.terminate();
    engine = loaded = null;
  }
  function status(message, failed = false) {
    el("status").textContent = message;
    el("status").classList.toggle("local-error", failed);
  }
  function clearResult() {
    output.value = "";
    path = null;
    el("result").hidden = true;
    status("");
  }
  function current() { return routeLocal(mode.value, text.value, query.value, states); }
  function valid(input) {
    return !!input.text && text.value.length <= maxInput && (input.task !== "search" || !!input.query);
  }
  async function refresh(pack) {
    states[pack.id] = await stateOf(pack);
  }
  function renderDownload() {
    const state = states[pending.id], left = pending.bytes - (state?.bytes || 0);
    el("name").textContent = pending.title;
    el("source").textContent = pending.label;
    el("size").textContent = left === pending.bytes ? sizeOf(left) + " download" : sizeOf(left) + " remaining of " + sizeOf(pending.bytes);
    el("storage").textContent = pending.description + (usesWasm(pending)
      ? " The model comes from Hugging Face. The shared runtime may need another 11–18 MB."
      : " Downloaded from InFlite. No language model needed.");
    el("install").textContent = (state?.bytes ? "Resume" : "Download") + (afterInstall ? " and run" : "");
  }
  function update() {
    const busy = phase !== "idle", input = current(), pack = packs[input.pack], saved = states[input.pack];
    const installing = phase === "install", running = phase === "generate" || phase === "load";
    el("tabs").hidden = !!pending || busy;
    el("home").setAttribute("aria-pressed", String(!library));
    el("manage").setAttribute("aria-pressed", String(library));
    el("editor").hidden = !!pending || library || !prefs.enabled || (busy && !running);
    el("disabled").hidden = library || prefs.enabled || busy;
    el("library").hidden = !library || !!pending || busy;
    el("setup").hidden = !pending || busy;
    el("progress").hidden = !installing;
    el("stop").hidden = !installing && !running;
    el("stop").textContent = installing ? "Pause download" : "Stop";
    text.readOnly = query.readOnly = mode.disabled = busy;
    el("find").hidden = mode.value !== "search";
    el("examples").hidden = !!text.value || mode.value !== "auto";
    const message = draft();
    el("draft").hidden = busy || !!text.value || !message?.trim() || message.length > maxInput;
    el("count").textContent = text.value.length > maxInput
      ? "Shorten by " + (text.value.length - maxInput) + " characters"
      : text.value.length + " / " + maxInput;
    el("count").classList.toggle("local-error", text.value.length > maxInput);
    const ready = !pack || saved?.ready;
    const canRun = !pack || (capable && (!usesWasm(pack) || !!window.WebAssembly));
    el("run").hidden = busy;
    el("run").disabled = !valid(input) || !canRun;
    el("run").textContent = !valid(input) ? "Run on device" : ready ? modes[input.task] : "Review download";
    el("route").textContent = !text.value.trim() && mode.value === "auto"
      ? "Ask Hive to check tone, find dates or open an app. Plain text gets a spelling check."
      : !canRun ? "This tool needs browser storage and worker support."
      : modes[input.task] + " · " + (!pack ? "Built in" : ready ? pack.title + " installed" :
          pack.title + " · " + sizeOf(Math.max(0, pack.bytes - (saved?.bytes || 0))) + (saved?.bytes ? " left" : ""));
    if (mode.value === "auto" && input.task === "highlights" && /^summar/i.test(text.value.trim())) {
      el("route").textContent += ". Select Summarise for a rewritten summary.";
    }
    if (pending && !busy) renderDownload();
    if (!el("library").hidden) renderLibrary();
  }
  function renderLibrary() {
    const list = el("packs");
    list.replaceChildren();
    el("total").textContent = sizeOf(available.reduce((n,p) => n + (states[p.id]?.bytes || 0), 0));
    for (const pack of available) {
      const state = states[pack.id];
      const row = document.createElement("div"), info = document.createElement("div");
      const title = document.createElement("strong"), summary = document.createElement("p");
      row.className = "local-item"; summary.className = "field-help";
      title.textContent = pack.title;
      summary.textContent = state?.ready ? sizeOf(pack.bytes) + (stale(state) ? " · Unused for 30 days" : " · Installed") :
        (state?.bytes ? sizeOf(state.bytes) + " of " + sizeOf(pack.bytes) + " · Paused" : sizeOf(pack.bytes) + " · " + pack.description);
      info.append(title, summary); row.append(info);
      function action(label, kind) {
        const button = document.createElement("button");
        button.type = "button"; button.textContent = label;
        button.dataset.pack = pack.id; button.dataset.operation = kind;
        button.setAttribute("aria-label", label + " " + pack.title);
        button.className = kind === "remove" ? "danger-text" : "quiet-button";
        button.disabled = !state || (kind !== "remove" && !prefs.enabled);
        row.append(button);
      }
      if (!state?.ready) action(state?.bytes ? "Resume" : "Get", "get");
      if (state?.bytes) action("Remove", "remove");
      list.append(row);
    }
  }
  // One pending operation at a time. A cancelled worker cannot write into
  // another sheet or return a result for text edited after cancellation.
  function exchange(worker, message, expected, abort) {
    return new Promise((resolve, reject) => {
      let timer;
      const finish = (error, response) => {
        clearTimeout(timer);
        abort.removeEventListener("abort", cancel);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        if (error) reject(error); else resolve(response);
      };
      const cancel = () => finish(Error("cancelled"));
      const restart = () => {
        clearTimeout(timer);
        timer = setTimeout(() => finish(Error("timeout")), 120000);
      };
      if (abort.aborted) return cancel();
      abort.addEventListener("abort", cancel, { once: true });
      worker.onerror = worker.onmessageerror = () => finish(Error(phase === "install" ? "download" : "engine"));
      worker.onmessage = ({ data }) => {
        if (data?.type === "progress" && phase === "install") {
          restart();
          el("meter").value = data.percent;
          status(data.percent === 100 ? "Verifying download…" : "Downloading · " + data.percent + "%");
        } else if (data?.type === expected) finish(null, data);
        else finish(Error(data?.code || "engine"));
      };
      restart();
      try { worker.postMessage(message); } catch (error) { finish(error); }
    });
  }

  function requestDownload(pack, input = null) {
    release();
    pending = pack; afterInstall = input;
    status(""); update();
    el("name").focus({ preventScroll: true });
  }
  async function install(pack, abort) {
    if (await entry(pack)) return;
    const storage = await navigator.storage?.estimate?.().catch(() => null);
    const left = pack.bytes - (states[pack.id]?.bytes || 0);
    if (storage?.quota && storage.quota - storage.usage < left + (usesWasm(pack) ? 20000000 : 100000)) throw Error("storage");
    abort.throwIfAborted();
    const downloader = new Worker("/hive/local/download.js", { type: "module" });
    try {
      await exchange(downloader, pack.id, "installed", abort);
      // Observe the marker from the page before terminating the download worker.
      if (!await entry(pack)) throw Error("download");
    } finally { downloader.terminate(); }
  }
  function show({ result, review, path: destination }) {
    path = destination;
    output.value = result;
    el("heading").textContent = "Result";
    el("review").textContent = review;
    el("open").hidden = !path;
    if (path) el("open").textContent = "Open " + result;
    el("copy").disabled = false;
    el("result").hidden = false;
  }
  async function generate(pack, input, abort) {
    clearTimeout(idle);
    if (!await entry(pack)) throw Error("missing");
    abort.throwIfAborted();
    if (loaded !== pack) {
      release();
      phase = "load"; status("Loading " + pack.title + "…"); update();
      engine = new Worker("/hive/local/engine.js", { type:"module" });
      await exchange(engine, {load:pack.id}, "ready", abort);
      loaded = pack;
    }
    abort.throwIfAborted();
    phase = "generate"; status("Working on this device…"); update();
    const result = await exchange(engine, input, "result", abort);
    abort.throwIfAborted();
    const review = pack === model ? reviewLocalAnswer(input.task, input.text, result.text) : reviews[input.task];
    show({ result:result.text, review });
    idle = setTimeout(release, 90000);
  }
  async function act(kind, pack, input) {
    if (phase !== "idle" || signal.aborted) return;
    clearResult();
    operation = new AbortController();
    const abort = operation.signal;
    phase = kind;
    const installing = kind === "install";
    pending = afterInstall = null;
    el("meter").removeAttribute("value");
    status(installing ? "Preparing download…" : kind === "remove" ? "Removing…" : "Opening tool…"); update();
    let message = "", failed = false;
    try {
      await exclusive(pack, async () => {
        abort.throwIfAborted();
        try {
          if (kind === "remove") {
            release();
            await removed(pack);
            message = pack.title + " removed.";
          }
          if (installing) {
            await install(pack, abort);
            if (!input) message = pack.title + " installed.";
          }
          abort.throwIfAborted();
          if (input) await generate(pack, input, abort);
        } catch (error) {
          if (["missing", "integrity"].includes(error.message)) await removed(pack);
          throw error;
        }
      });
    } catch (error) {
      release();
      failed = !abort.aborted;
      message = failed ? errors[error.message] || errors[kind] || errors.engine
        : installing ? "Download paused. Resume in Downloads." : "Stopped.";
    } finally {
      await refresh(pack).catch(() => { delete states[pack.id]; });
      operation = null;
      if (!signal.aborted) {
        if (abort.aborted && installing && !states[pack.id]?.bytes) message = "Download stopped.";
        phase = "idle"; update(); status(message, failed);
        if (!el("result").hidden) el("result").scrollIntoView({ block:"nearest" });
      }
    }
  }
  function reset() {
    release();
    text.value = output.value = query.value = "";
    mode.value = "auto";
    pending = afterInstall = null;
    clearResult();
  }
  signal.addEventListener("abort", () => {
    operation?.abort(); reset();
    for (const id of ["tabs","setup","editor","library","disabled","progress","stop"]) el(id).hidden = true;
    status("Checking this browser…");
  }, { once:true });

  mode.replaceChildren(...Object.entries(modes).map(([key, name]) => new Option(name, key)));
  for (const key of Object.keys(options)) {
    const checkbox = el(key);
    checkbox.checked = prefs[key];
    listen(checkbox, "change", () => {
      prefs[key] = checkbox.checked;
      if (!prefs.enabled) reset();
      update();
      try { localStorage.setItem(settingsKey, JSON.stringify(prefs)); }
      catch { status("This browser could not save preferences.", true); }
    });
  }
  listen(el("enable"), "click", () => el("enabled").click());
  listen(el("home"), "click", () => { library = false; status(""); update(); });
  listen(el("manage"), "click", () => { library = true; status(""); update(); });
  listen(el("packs"), "click", async event => {
    const button = event.target.closest("button[data-pack]");
    if (!button || phase !== "idle") return;
    const pack = packs[button.dataset.pack];
    if (button.dataset.operation === "remove") {
      if (await confirmRemove(pack.title) && !signal.aborted) void act("remove", pack);
    } else requestDownload(pack);
  });
  listen(el("back"), "click", () => {
    pending = afterInstall = null; status(""); update();
  });
  for (const field of [text, query, mode]) listen(field, field === mode ? "change" : "input", () => {
    clearResult(); update();
  });
  listen(el("examples"), "click", event => {
    if (event.target.dataset.example) { text.value = event.target.dataset.example; clearResult(); update(); }
  });
  listen(output, "input", () => { el("copy").disabled = !output.value.trim(); el("open").hidden = true; });
  listen(el("draft"), "click", () => { text.value = draft(); clearResult(); update(); text.focus(); });
  listen(el("stop"), "click", () => operation?.abort());
  listen(el("install"), "click", () => {
    if (pending) void act("install", pending, afterInstall);
  });
  listen(el("run"), "click", () => {
    const input = current();
    if (!valid(input) || !prefs.enabled || phase !== "idle") return;
    clearResult();
    if (!input.pack) {
      try { show(builtIn(input)); el("result").scrollIntoView({block:"nearest"}); }
      catch (e) { status(errors[e.message] || "Try a different tool.", true); }
    } else if (!states[input.pack]?.ready) requestDownload(packs[input.pack], input);
    else void act("load", packs[input.pack], input);
  });
  listen(el("open"), "click", () => { if (path) openApp(path); });
  listen(el("copy"), "click", async () => {
    try { await navigator.clipboard.writeText(output.value); if (!signal.aborted) status("Copied."); }
    catch { if (!signal.aborted) { output.select(); status("Select Copy to copy the text."); } }
  });

  async function start() {
    update();
    if (capable) await Promise.all(available.map(async pack => {
      await refresh(pack);
      const state = states[pack.id];
      if (!state.ready || signal.aborted) return;
      if (!state.used || (prefs.cleanup && stale(state))) await exclusive(pack, async () => {
        const latest = await stateOf(pack);
        if (signal.aborted || !latest.ready) return;
        if (!latest.used) await touch(pack, await caches.open(cacheName(pack)));
        else if (prefs.cleanup && stale(latest)) await removed(pack);
        await refresh(pack);
      }).catch(() => {});
    }));
  }
  start().catch(() => status("Some downloads could not be checked.", true)).finally(() => {
    if (signal.aborted) return;
    phase = "idle";
    if (!el("status").classList.contains("local-error")) status("");
    if (prefs.enabled && request) text.value = request;
    update();
    if (text.value && text.value.length <= maxInput) el("run").click();
  });
}
