import { packs, model, tiers, isWriting, isVision, fullSize, maxPhoto, photoSide, maxInput, maxChat, sizeOf, checkedInsight, reviewLocalAnswer, usesWasm } from "./local-model.js";
import { stateOf, entry, stale, exclusive, removed, cacheName, touch, exchange, install, preferences, settingsKey, savePreferences, watchWriting, writingStatus, writingPack, wantedWriting, anyWriting } from "./local-storage.js";
import { builtIn, modes, routeLocal } from "./local-router.js";
import { useGpu, gpuStarting, gpuSettled, gpuFailed, gpuReset, gpuPaused, filesKept, storageAdvice, recordSpeed, measuredSpeed, wordsPerSecond, loadStarting, loadSettled, crashesOf } from "./local-device.js";

export const errors = {
  storage: "This browser couldn’t keep all the files. Free up space or use a regular tab, then try again.",
  download: "The download stopped. Check your connection and try again. Complete parts are saved.",
  missing: "Some files are missing. Open Downloads to resume or reinstall this tool.",
  integrity: "The files failed verification and were removed. Download again to continue.",
  busy: "Another tab is using this tool. Try again in a moment.",
  long: "Try a shorter passage. This one is too long for the tool.",
  incomplete: "Hive couldn’t finish this passage. Try a shorter selection.",
  changed: "A suggestion may have changed a detail. It was discarded. Try a shorter selection.",
  engine: "The tool couldn’t load. Check your connection or free up device memory.",
  remove: "Check your browser storage settings and try again.",
  timeout: "Hive stopped waiting. Try a shorter passage or free up device memory.",
  calculation: "Enter two numbers with +, −, × or ÷. Check that the result is in range.",
  app: "Name one InFlite app, such as “Open Fitness”.",
};
const reviews = {
  spelling: "British English suggestions. Check names, contractions and context before changing your text.",
  tone: "An estimate based on wording. Humour and context can change the meaning.",
  search: "Closest sentences from your text. Check the original for context.",
  highlights: "Selected sentences in their original order. Important details may be missing.",
};
// A projector comes with its pack and isn't listed on its own.
const available = Object.values(packs).filter(pack => pack.kind !== "projector");

// Today, the editor and chat each have a client. The model lock serialises
// inference, but it doesn't cover idle workers, each of which holds the model.
let idleWorker;
// Where Writing last ran in this page: "gpu", "cpu" or null.
let ranOn = null;
function beginWork(release) {
  if (idleWorker && idleWorker !== release) idleWorker();
  idleWorker = null;
}
function keepWarm(release,delay=90000) {
  if (document.hidden) return release();
  beginWork(release);
  idleWorker = release;
  return setTimeout(release, delay);
}
if (typeof document !== "undefined") {
  // A page that's hidden or closed normally didn't crash: clear the GPU guard.
  document.addEventListener("visibilitychange", () => { if (document.hidden) { idleWorker?.(); gpuSettled(); loadSettled(); } });
  window.addEventListener("pagehide", () => { idleWorker?.(); gpuSettled(); loadSettled(); });
}

export function mountLocalTool(root, { signal, session, draft, resume, onDraft, confirmRemove, openApp, request = "", manage = false }) {
  const el = id => root.querySelector("#local-" + id);
  const text = el("text"), output = el("output"), mode = el("mode"), query = el("query");
  const listen = (target, event, action) => target.addEventListener(event, action, { signal });
  const capable = !!(window.isSecureContext && window.Worker && navigator.locks && window.caches);
  const prefs = preferences(), states = {};
  // Hive 9.1: the Writing size this tool runs (see writingPack), and the one a background download fetches.
  let active = model;
  const packOf = id => isWriting(packs[id]) ? active : packs[id];
  const backgroundPack = () => writingStatus.pack || tiers[wantedWriting(null, prefs).tier] || model;
  async function resolveWriting() {
    const found = await writingPack(prefs.gpu ? null : false);
    active = found.pack || found.wanted || model;
    return found;
  }
  let phase = "checking", library = manage, pending, afterInstall, operation, engine, loaded, idle, path, keepShown = false;
  const downloading = () => prefs.background && prefs.enabled && ["busy","downloading"].includes(writingStatus.phase);
  function setPreference(key, value) {
    const next = { ...preferences(), [key]:value };
    try { savePreferences(next); }
    catch { if (key === "tier") el(key).value = prefs[key]; else el(key).checked = prefs[key]; status("This browser could not save preferences.", true); return false; }
    Object.assign(prefs, next);
    // Turning the graphics processor back on clears an earlier crash pause.
    if (key === "gpu" && value) gpuReset();
    if (prefs.background && prefs.enabled) watchWriting(session);
    if (!prefs.enabled) reset();
    if (key === "tier" || key === "gpu") void resolveWriting().then(() => { if (!signal.aborted) update(); });
    update();
    return true;
  }
  function downloadInfo() {
    const elInfo = el("background-info");
    const progress = writingStatus.phase, size = sizeOf(backgroundPack().bytes);
    elInfo.textContent = !capable || !window.WebAssembly ? "This browser does not support local downloads."
      : !prefs.background || !prefs.enabled ? size + " · Uses mobile data or Wi-Fi while InFlite is open."
      : progress === "downloading" ? (writingStatus.percent === 100 ? "Verifying download…" : "Downloading · " + writingStatus.percent + "% of " + size)
      : progress === "busy" ? "Writing is in use in another tab."
      : progress === "storage" ? errors.storage
      : progress === "paused" ? "Paused. Reconnect or turn this off and on to retry."
      : states[backgroundPack().id]?.ready ? "Installed on this device." : "Waiting to download · " + size;
  }
  // Hive 9.1: which Writing size is in use, and why.
  function tierInfo() {
    const choice = wantedWriting(ranOn ? ranOn === "gpu" : null, prefs), wanted = tiers[choice.tier] || model;
    const sizes = { auto:"Automatic", compact:"Compact · " + sizeOf(tiers.compact.bytes), standard:"Standard · " + sizeOf(tiers.standard.bytes), plus:"Plus · " + sizeOf(tiers.plus.bytes) };
    const select = el("tier");
    if (select.options.length !== 4) select.replaceChildren(...Object.entries(sizes).map(([key, name]) => new Option(name, key)));
    select.value = prefs.tier;
    select.disabled = !prefs.enabled;
    const using = states[active.id]?.ready ? "Using " + active.title.replace("Writing · ", "") + (active === model ? " (" + model.label + ")" : " (" + active.label + ")") + "." : "";
    el("tier-info").textContent = [
      choice.steppedDown ? wanted.title.replace("Writing · ", "") + " is smaller: the larger model stopped this page twice in two weeks." : "",
      prefs.tier === "plus" && !prefs.gpu ? "Plus needs the graphics processor." : "",
      choice.offerPlus ? "Plus would suit this device: its graphics processor is fast enough." : "",
      using || (prefs.tier === "auto" ? "Hive picks the size that runs well here." : ""),
      !states[wanted.id]?.ready && states[active.id]?.ready && wanted !== active ? "Get " + wanted.title.replace("Writing · ", "") + " in Downloads to switch." : "",
    ].filter(Boolean).join(" ");
  }
  // Hive 9.1: the speed this device has measured on real answers, once there are three.
  function speedNote() {
    const backend = ranOn || (prefs.gpu && navigator.gpu ? "gpu" : "cpu"), rate = measuredSpeed(active.tier, backend);
    return rate ? " About " + wordsPerSecond(rate) + " words a second here." : "";
  }
  function gpuInfo() {
    const supported = !!navigator.gpu;
    el("gpu").disabled = !prefs.enabled || !supported;
    el("gpu-info").textContent = (!supported ? "This browser can’t use the graphics processor. Writing runs on the processor."
      : !prefs.gpu ? "Writing runs on the processor."
      : gpuPaused() ? "Paused after a problem. Writing uses the processor for now. Turn this off and on to try again."
      : ranOn === "gpu" ? "Writing ran on the graphics processor."
      : ranOn === "cpu" ? "Writing ran on the processor. This device’s graphics processor wasn’t suitable."
      : "Faster on recent iPhones. Hive uses the processor if it fails.") + speedNote();
  }
  async function keepInfo() {
    if (keepShown) return;
    keepShown = true;
    const kept = await filesKept();
    if (!signal.aborted) el("keep").textContent = "Downloads are shared across InFlite apps. " + storageAdvice(kept);
  }
  function release() {
    if (idleWorker === release) idleWorker = null;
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
    const state = states[pending.id], left = fullSize(pending) - (state?.bytes || 0);
    el("name").textContent = pending.title;
    el("source").textContent = pending.label;
    el("size").textContent = left === fullSize(pending) ? sizeOf(left) + " download" : sizeOf(left) + " remaining of " + sizeOf(fullSize(pending));
    el("storage").textContent = pending.description + (usesWasm(pending)
      ? " The model comes from Hugging Face. The shared runtime may need another 11–18 MB."
      : " Downloaded from InFlite. No language model needed.");
    el("install").textContent = (state?.bytes ? "Resume" : "Download") + (afterInstall ? " and run" : "");
  }
  function update() {
    const busy = phase !== "idle", input = current(), pack = packOf(input.pack), saved = pack && states[pack.id];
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
    const waiting = isWriting(pack) && pack === backgroundPack() && !ready && downloading();
    el("background").disabled = !prefs.enabled || !capable || !window.WebAssembly;
    el("automatic").disabled = !prefs.enabled;
    el("lookups").disabled = !prefs.enabled;
    downloadInfo(); gpuInfo(); tierInfo();
    if (library) void keepInfo();
    const canRun = !pack || (capable && (!usesWasm(pack) || !!window.WebAssembly));
    el("run").hidden = busy;
    el("run").disabled = !valid(input) || !canRun || waiting;
    el("run").textContent = waiting ? "Downloading Writing…" : !valid(input) ? "Run on device" : ready ? modes[input.task] : "Review download";
    el("route").textContent = !text.value.trim() && mode.value === "auto"
      ? "Ask Hive to check tone, find dates or open an app. Plain text gets a spelling check."
      : !canRun ? "This tool needs browser storage and worker support."
      : modes[input.task] + " · " + (!pack ? "Built in" : ready ? pack.title + " installed" :
          pack.title + " · " + sizeOf(Math.max(0, fullSize(pack) - (saved?.bytes || 0))) + (saved?.bytes ? " left" : ""));
    if (mode.value === "auto" && input.task === "highlights" && /^summar/i.test(text.value.trim())) {
      el("route").textContent += ". Select Summarise for a rewritten summary.";
    }
    if (pending && !busy) renderDownload();
    if (!el("library").hidden) renderLibrary();
  }
  function renderTotal() {
    const total = available.reduce((bytes, pack) => {
      const saved = states[pack.id]?.bytes || 0;
      return bytes + (pack === backgroundPack() && writingStatus.phase === "downloading"
        ? Math.max(saved, Math.floor(pack.bytes * writingStatus.percent / 100)) : saved);
    }, 0);
    el("total").textContent = sizeOf(total);
  }
  function renderLibrary() {
    const list = el("packs");
    list.replaceChildren();
    renderTotal();
    for (const pack of available) {
      const state = states[pack.id];
      const row = document.createElement("div"), info = document.createElement("div");
      const title = document.createElement("strong"), summary = document.createElement("p");
      row.className = "local-item"; summary.className = "field-help";
      title.textContent = pack.title;
      const transferring = pack === backgroundPack() && !state?.ready && downloading();
      const size = sizeOf(fullSize(pack));
      summary.textContent = transferring ? size + " · Downloading in the background" : state?.ready ? size + (stale(state) ? " · Unused for 30 days" : " · Installed") :
        (state?.bytes ? sizeOf(state.bytes) + " of " + size + " · Paused" : size + " · " + pack.description);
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
      if (transferring) action("Pause", "pause");
      else {
        if (!state?.ready) action(state?.bytes ? "Resume" : "Get", "get");
        if (state?.bytes) action("Remove", "remove");
      }
      list.append(row);
    }
  }
  function requestDownload(pack, input = null) {
    release();
    pending = pack; afterInstall = input;
    status(""); update();
    el("name").focus({ preventScroll: true });
  }
  function show({ result, review, path: destination }) {
    path = destination;
    output.value = result;
    el("heading").textContent = "Result";
    el("review").textContent = review;
    el("open").hidden = !path;
    if (path) el("open").textContent = "Open " + result;
    el("copy").disabled = false;
    el("reuse").disabled = false;
    el("reuse").hidden = !!path || (!isWriting(loaded) && !states[active.id]?.ready) || result.length > maxInput;
    el("result").hidden = false;
  }
  async function generate(pack, input, abort) {
    await rememberEditor();
    abort.throwIfAborted();
    beginWork(release);
    clearTimeout(idle);
    if (!await entry(pack)) throw Error("missing");
    abort.throwIfAborted();
    let guarded = false;
    if (loaded !== pack) {
      release();
      phase = "load"; status("Loading " + pack.title + "…"); update();
      const gpu = isWriting(pack) && await useGpu({ enabled: prefs.gpu });
      abort.throwIfAborted();
      engine = new Worker("/hive/local/engine.js", { type:"module" });
      if (gpu) gpuStarting();
      if (isWriting(pack)) { crashesOf(); loadStarting(pack.tier); }
      let ready;
      try { ready = await exchange(engine, {load:pack.id, gpu}, "ready", abort, undefined, data => { if (data.type === "backend" && data.failed) gpuFailed(); }); }
      catch (error) { if (gpu && !abort.aborted) gpuFailed(); else if (gpu) gpuSettled(); loadSettled(); throw error; }
      if (isWriting(pack)) ranOn = ready?.gpu === true ? "gpu" : "cpu";
      guarded = gpu;
      loaded = pack;
    }
    abort.throwIfAborted();
    phase = "generate"; status("Working on this device…"); update();
    let result;
    try {
      result = await exchange(engine, input, "result", abort, undefined, data => {
        if (data.type !== "partial" || typeof data.text !== "string") return;
        // Unchecked text is shown read-only until review replaces it.
        output.value = data.text; output.readOnly = true; output.dataset.unchecked = "true";
        el("heading").textContent = "Writing… not checked yet";
        el("result").hidden = false;
      });
    } catch (error) {
      output.value = ""; el("result").hidden = true;
      if (guarded) ranOn === "gpu" && error.message === "engine" ? gpuFailed() : gpuSettled();
      loadSettled();
      throw error;
    }
    finally { output.readOnly = false; delete output.dataset.unchecked; }
    if (guarded) gpuSettled();
    loadSettled();
    if (isWriting(pack)) recordSpeed(pack.tier, ranOn, result.pace);
    abort.throwIfAborted();
    const review = isWriting(pack) ? reviewLocalAnswer(input.task, input.text, result.text) : reviews[input.task];
    show({ result:result.text, review });
    idle = keepWarm(release);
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
            await install(pack, abort, percent => {
              el("meter").value = percent;
              status(percent === 100 ? "Verifying download…" : "Downloading · " + percent + "%");
            });
            keepShown = false;
            if (!input) message = pack.title + " installed.";
          }
          abort.throwIfAborted();
          if (input) await generate(pack, input, abort);
        } catch (error) {
          // readWeights already discarded the missing part and any orphaned
          // tail. Keep the verified prefix for Resume.
          if (error.message === "integrity") await removed(pack);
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
      if (isWriting(pack)) { await resolveWriting().catch(() => {}); window.dispatchEvent(new Event("hive-local-catalog")); }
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
  for (const key of Object.keys(prefs)) {
    const control = el(key);
    if (key === "tier") { listen(control, "change", () => setPreference(key, control.value)); continue; }
    control.checked = prefs[key];
    listen(control, "change", () => setPreference(key, control.checked));
  }
  let priorPhase = writingStatus.phase;
  listen(window, "hive-local-progress", async () => {
    downloadInfo();
    if (!el("library").hidden) renderTotal();
    if (priorPhase === writingStatus.phase) return;
    priorPhase = writingStatus.phase;
    if (capable) await Promise.all([refresh(backgroundPack()), resolveWriting()]).catch(() => {});
    if (!signal.aborted) update();
  });
  listen(window, "storage", event => {
    if (event.key && event.key !== settingsKey) return;
    Object.assign(prefs, preferences());
    for (const key of Object.keys(prefs)) if (key !== "tier") el(key).checked = prefs[key];
    if (!prefs.enabled) { operation?.abort(); reset(); }
    update();
  });
  listen(el("enable"), "click", () => el("enabled").click());
  // (the Hive app owns the account's conversations; it asks before deleting them)
  listen(el("history-clear"), "click", () => window.dispatchEvent(new Event("hive-history-clear")));
  listen(el("index-clear"), "click", () => window.dispatchEvent(new Event("hive-index-clear")));
  // Hive 10.0.1: every step of sync's keys, run here with throwaway keys (hive/roof/local-sync-keys.js). Nothing is sent.
  listen(el("sync-check"), "click", async () => {
    const button = el("sync-check"), info = el("sync-info");
    if (button.disabled) return;
    button.disabled = true;
    info.textContent = "Checking this device…";
    let text;
    try {
      const { readinessCheck } = await import("./local-sync-keys.js");
      const result = await readinessCheck();
      const failed = result.steps.find(s => !s.ok)?.name;
      const kept = await navigator.storage?.persisted?.().catch(() => null);
      text = result.ok
        ? "This device is ready for sync: it keeps its keys where they can’t be copied, and recovery and approving devices work (" + (result.ms / 1000).toFixed(1) + " s)." +
          (kept === false ? " Add Hive to your Home Screen so the browser keeps them." : "")
        : "This browser can’t sync yet: " + ({ keys: "it can’t keep keys safely", recovery: "the recovery key didn’t work", devices: "approving devices didn’t work" }[failed] || "a check failed") + ". Nothing was sent.";
    } catch { text = "This browser can’t run the sync check. Nothing was sent."; }
    if (!signal?.aborted) { info.textContent = text; button.disabled = false; }
  });
  listen(el("home"), "click", () => { library = false; status(""); update(); });
  listen(el("manage"), "click", () => { library = true; keepShown = false; status(""); update(); });
  listen(el("packs"), "click", async event => {
    const button = event.target.closest("button[data-pack]");
    if (!button || phase !== "idle") return;
    const pack = packs[button.dataset.pack];
    if (button.dataset.operation === "pause") {
      if (setPreference("background", false)) el("background").checked = false;
    } else if (button.dataset.operation === "remove") {
      if (!await confirmRemove(pack.title) || signal.aborted) return;
      if (pack === backgroundPack() && prefs.background) {
        if (!setPreference("background", false)) return;
        el("background").checked = false;
      }
      void act("remove", pack);
    } else requestDownload(pack);
  });
  listen(el("back"), "click", () => {
    pending = afterInstall = null; status(""); update();
  });
  function rememberEditor() {
    return onDraft?.(text.value || query.value ? { text:text.value.slice(0,12000), query:query.value, task:mode.value } : null);
  }
  for (const field of [text, query, mode]) listen(field, field === mode ? "change" : "input", () => {
    void rememberEditor();
    clearResult(); update();
  });
  listen(el("examples"), "click", event => {
    if (event.target.dataset.example) { text.value = event.target.dataset.example; void rememberEditor(); clearResult(); update(); }
  });
  listen(output, "input", () => {
    el("copy").disabled = !output.value.trim();
    el("reuse").disabled = !output.value.trim() || output.value.length > maxInput;
    el("open").hidden = true;
  });
  listen(el("reuse"), "click", () => {
    text.value = output.value;
    query.value = "";
    mode.value = "rewrite";
    void rememberEditor(); clearResult(); update(); mode.focus();
  });
  listen(el("draft"), "click", () => { text.value = draft(); void rememberEditor(); clearResult(); update(); text.focus(); });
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
    } else if (!states[packOf(input.pack).id]?.ready) requestDownload(packOf(input.pack), input);
    else void act("load", packOf(input.pack), input);
  });
  listen(el("open"), "click", () => { if (path) openApp(path); });
  listen(el("copy"), "click", async () => {
    try { await navigator.clipboard.writeText(output.value); if (!signal.aborted) status("Copied."); }
    catch { if (!signal.aborted) { output.select(); status("Select Copy to copy the text."); } }
  });

  async function start() {
    if (prefs.background && prefs.enabled) watchWriting(session);
    update();
    if (capable) await Promise.all(available.map(async pack => {
      await refresh(pack);
      const state = states[pack.id];
      if (!state.ready || signal.aborted) return;
      if (!state.used || (prefs.cleanup && stale(state))) await exclusive(pack, async () => {
        const latest = await stateOf(pack);
        if (signal.aborted || !latest.ready) return;
        if (!latest.used) await touch(pack, await caches.open(cacheName(pack)));
        else if (prefs.cleanup && stale(latest)) {
          if (pack === backgroundPack() && prefs.background) {
            if (!setPreference("background", false)) return;
            el("background").checked = false;
          }
          await removed(pack);
          if (isWriting(pack)) window.dispatchEvent(new Event("hive-local-catalog"));
        }
        await refresh(pack);
      }).catch(() => {});
    }));
    if (capable) await resolveWriting().catch(() => {});
  }
  start().catch(() => status("Some downloads could not be checked.", true)).finally(() => {
    if (signal.aborted) return;
    phase = "idle";
    if (!el("status").classList.contains("local-error")) status("");
    if (prefs.enabled && resume) {
      mode.value = resume.task;
      text.value = resume.text;
      query.value = resume.query;
      status("Your local draft was restored.");
      update();
      return;
    }
    if (prefs.enabled && request) {
      if (typeof request === "string") text.value = request;
      else { mode.value = request.task; text.value = request.text; }
    }
    update();
    if (text.value && text.value.length <= maxInput) el("run").click();
  });
}

// The main conversation has its own short-lived worker. Nothing here starts
// a download, calls the conversation API or writes text to browser storage.
export function createLocalChat() {
  let engine, idle, loadedPack = null;
  function release() {
    if (idleWorker === release) idleWorker = null;
    clearTimeout(idle);
    engine?.terminate();
    engine = loadedPack = null;
  }
  // Which processor answered last: "gpu", "cpu", or null before the first load.
  let backend = null;
  async function run(input, signal, report = () => {}, partial = () => {}) {
    signal.throwIfAborted();
    const prefs = preferences();
    if (!prefs.enabled) throw Error("disabled");
    if (input.text.length > (input.task === "chat" ? maxChat : maxInput)) throw Error("long");
    if (input.task === "chat") {
      const route = routeLocal("auto", input.text, "", { writing:{ ready:true } });
      if (["calculate","dates"].includes(route.task))
        return { text:builtIn(route).result };
    }
    if (!window.isSecureContext || !window.Worker || !navigator.locks || !window.caches || !window.WebAssembly) throw Error("engine");
    // (one lock for every Writing size: see exclusive)
    return exclusive(model, async () => {
      beginWork(release);
      clearTimeout(idle);
      let trying = null;
      try {
        signal.throwIfAborted();
        // Hive 9.1: the size this device should use, among those installed. A warm worker keeps answering only
        // while it still holds that size.
        let chosen = (await writingPack(backend ? backend === "gpu" : null)).pack;
        if (!chosen) throw Error("missing");
        // Measured (tools/hive-engine-probe.mjs): Compact calls every plan step a note, so it isn't asked.
        if (input.task === "plan" && chosen.tier === "compact") throw Error("unsupported");
        if (engine && chosen !== loadedPack) release();
        signal.throwIfAborted();
        // Mobile browsers can reclaim a previously loaded worker between
        // turns. Only a failed warm worker gets one fresh attempt.
        let result;
        const notice = data => {
          if (data.type === "partial" && typeof data.text === "string") partial(data.text);
          if (data.type === "backend" && data.failed) { gpuFailed(); ranOn = backend = "cpu"; }
        };
        if (engine) {
          report("Writing locally…");
          try { result = await exchange(engine, input, "result", signal, undefined, notice); }
          catch (error) {
            if (signal.aborted || error.message !== "engine") throw error;
            // A failure while answering on the GPU: use the processor next time.
            if (backend === "gpu") gpuFailed();
            release();
            report("Restarting Hive…");
          }
        } else report("Loading on-device model…");
        for (let attempt = 0; !result; attempt++) {
          signal.throwIfAborted();
          crashesOf();
          const gpu = await useGpu({ enabled: prefs.gpu });
          signal.throwIfAborted();
          chosen = trying = (await writingPack(gpu)).pack;
          if (!chosen) throw Error("missing");
          engine = new Worker("/hive/local/engine.js", { type:"module" });
          // If iOS ends the page during a GPU load, the guard stays behind and
          // the next load uses the processor (see local-device.js).
          if (gpu) gpuStarting();
          // Hive 9.1: the same kind of guard, on either processor, counts crashes for the model size.
          loadStarting(chosen.tier);
          let ready;
          try { ready = await exchange(engine, { load:chosen.id, gpu }, "ready", signal, undefined, notice); }
          catch (error) {
            if (gpu && !signal.aborted) gpuFailed(); else if (gpu) gpuSettled();
            loadSettled();
            // Plus runs only on the graphics processor: if that failed, try once more with the next size down.
            if (chosen.gpuOnly && gpu && !signal.aborted && !attempt && error.message === "engine") { release(); continue; }
            throw error;
          }
          ranOn = backend = ready?.gpu ? "gpu" : "cpu";
          loadedPack = chosen;
          signal.throwIfAborted();
          report("Writing locally…");
          // The guard also covers the first answer, when memory use peaks.
          try { result = await exchange(engine, input, "result", signal, undefined, notice); }
          catch (error) {
            if (backend === "gpu" && error.message === "engine") gpuFailed(); else if (gpu) gpuSettled();
            loadSettled();
            throw error;
          }
          if (gpu) gpuSettled();
          loadSettled();
        }
        recordSpeed(loadedPack.tier, backend, result.pace);
        signal.throwIfAborted();
        // Hive 9.2: a plan step is JSON the caller checks against the request (local-plan.js); it's never shown.
        if (input.task==="plan") { idle = keepWarm(release,input.idle); return {text:result.text}; }
        if (input.task==="insight") {
          // Rejected commentary does not invalidate a healthy, loaded model.
          idle = keepWarm(release,input.idle);
          return {text:checkedInsight(input.text,result.text)};
        }
        const review = reviewLocalAnswer(input.task, input.text, result.text, input.voice);
        idle = keepWarm(release,input.idle);
        const notes = [
          result.partial && "Partial reply. Ask for a shorter answer.",
          result.omitted && "Earlier messages didn’t fit, so this answer uses the latest ones.",
          result.brief && "A shorter answer while this device cools down.",
          input.voice?.length && "Written in your voice, from your own examples on this device.",
          review,
        ];
        return { text:result.text, review:notes.filter(Boolean).join(" "), partial:!!result.partial };
      } catch (error) {
        const attempted = loadedPack || trying;
        release();
        if (["missing","integrity"].includes(error.message)) {
          if (error.message === "integrity" && attempted) await removed(attempted);
          window.dispatchEvent(new Event("hive-local-catalog"));
        }
        throw error;
      }
    });
  }
  return { run, release, backend: () => backend, explain: error => errors[error.message] || errors.engine };
}

// Hive 9.4: one Writing engine for the page. Hive and every other app (fw.hive.generate, Rewrite with Hive) use this
// same instance, so a model that's already loaded answers them all, and two copies never load.
let shared;
export const sharedLocalChat = () => shared ??= createLocalChat();

// Hive 9.4: Your voice for one piece of writing: the person's examples closest to it (local-voice.js).
export async function voiceExamples(owner, current, text, signal) {
  const { voiceBook, voiceFor } = await import("./local-voice.js");
  const rows = await voiceBook(owner, current).list().catch(() => []);
  signal?.throwIfAborted();
  return voiceFor(text, rows);
}

// Hive 9.5: meanings for the personal index (local-index.js) and for what's searched, from Search & highlights. One
// worker, kept for half a minute between calls, and one call at a time: the index's slices and a search's question
// take turns. It never starts a download, and it doesn't release a warm Writing model (it's 20 MB beside it).
export function createLocalEmbedder() {
  let engine, idle, queue = Promise.resolve();
  const release = () => { clearTimeout(idle); engine?.terminate(); engine = null; };
  function vectors(lines, signal = new AbortController().signal) {
    const work = queue.catch(() => {}).then(async () => {
      signal.throwIfAborted();
      if (!preferences().enabled || !window.caches || !navigator.locks || !window.Worker) throw Error("disabled");
      if (!Array.isArray(lines) || !lines.length || lines.length > 6) throw Error("invalid");
      const pack = packs.meaning;
      if (!await entry(pack)) throw Error("missing");
      return exclusive(pack, async () => {
        clearTimeout(idle);
        try {
          if (!engine) {
            engine = new Worker("/hive/local/engine.js", { type: "module" });
            await exchange(engine, { load: pack.id }, "ready", signal);
          }
          const out = await exchange(engine, { task: "vectors", text: lines.join("\n") }, "result", signal);
          if (!Array.isArray(out.vectors) || out.vectors.length !== lines.length) throw Error("engine");
          idle = setTimeout(release, 30000);
          return out.vectors;
        } catch (error) {
          release();
          if (error.message === "integrity") await removed(pack);
          throw error;
        }
      });
    });
    queue = work;
    return work;
  }
  return { vectors, release, ready: async () => preferences().enabled && !!await entry(packs.meaning) };
}
let embedder;
export const sharedEmbedder = () => embedder ??= createLocalEmbedder();

// Hive 9.3: Photos reads the text in a photo on this device. It shares Writing's lock and releases any warm Writing
// worker before it loads, so the two never hold memory together. The image is a JPEG the page made (photoJpeg); the
// text comes back unchecked, for the person to compare with their photo.
export function createLocalReader() {
  let engine, idle;
  function release() {
    if (idleWorker === release) idleWorker = null;
    clearTimeout(idle);
    engine?.terminate();
    engine = null;
  }
  async function run(image, signal, report = () => {}) {
    signal.throwIfAborted();
    const prefs = preferences(), pack = packs.photos;
    if (!prefs.enabled) throw Error("disabled");
    if (!(image instanceof ArrayBuffer) || !image.byteLength || image.byteLength > maxPhoto) throw Error("invalid");
    if (!window.isSecureContext || !window.Worker || !navigator.locks || !window.caches || !window.WebAssembly) throw Error("engine");
    return exclusive(pack, async () => {
      beginWork(release);
      clearTimeout(idle);
      try {
        if (!await entry(pack)) throw Error("missing");
        signal.throwIfAborted();
        if (!engine) {
          report("Loading Photos…");
          const gpu = await useGpu({ enabled: prefs.gpu });
          signal.throwIfAborted();
          engine = new Worker("/hive/local/engine.js", { type:"module" });
          if (gpu) gpuStarting();
          loadStarting(pack.id);
          try { await exchange(engine, { load:pack.id, gpu }, "ready", signal, undefined, data => { if (data.type === "backend" && data.failed) gpuFailed(); }); }
          catch (error) { if (gpu && !signal.aborted) gpuFailed(); else if (gpu) gpuSettled(); loadSettled(); throw error; }
          if (gpu) gpuSettled();
          loadSettled();
        }
        report("Reading your photo on this device…");
        const result = await exchange(engine, { task:"photo", image }, "result", signal);
        idle = keepWarm(release, 60000);
        return { text: typeof result.text === "string" ? result.text : "", partial: !!result.partial };
      } catch (error) {
        release();
        if (["missing","integrity"].includes(error.message)) {
          if (error.message === "integrity") await removed(pack);
          window.dispatchEvent(new Event("hive-local-catalog"));
        }
        throw error;
      }
    });
  }
  return { run, release };
}

// Make the JPEG Photos reads from a photo the person chose: drawn again at most photoSide on its longest side, which
// also leaves behind the photo's location and other metadata. Returns an ArrayBuffer, or throws "invalid".
export async function photoJpeg(file) {
  if (!(file instanceof Blob) || !/^image\//.test(file.type || "image/") || file.size > 40 * 1024 * 1024) throw Error("invalid");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw Error("invalid"); });
  try {
    const scale = Math.min(1, photoSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    for (const quality of [0.86, 0.7, 0.55]) {
      const blob = canvas.convertToBlob ? await canvas.convertToBlob({ type:"image/jpeg", quality })
        : await new Promise(ok => canvas.toBlob(ok, "image/jpeg", quality));
      if (blob && blob.size <= maxPhoto) return await blob.arrayBuffer();
    }
    throw Error("invalid");
  } finally { bitmap.close?.(); }
}

// A brief, isolated selection. Reuse the installed Search & highlights
// weights and the same cross-tab lock. Never start a download here.
export async function selectLocalLines(task,text,signal,query) {
  signal.throwIfAborted();
  if (!preferences().enabled || !preferences().lookups || !window.caches || !navigator.locks ||
      !['digest','topics','search','highlights'].includes(task) || !text || text.length>maxInput) return null;
  const pack=packs.meaning;
  if (!await entry(pack)) {
    // A device with just Writing installed can still rank a preview. As
    // with Today, accept one selection, never model-authored commitments.
    if (task!=='digest' || !await anyWriting()) return null;
    signal.throwIfAborted();
    const input=text.split('\n').slice(0,8).map((line,i)=>String.fromCharCode(65+i)+') '+line.slice(0,140)).join('\n');
    const chat=createLocalChat();
    try { return (await chat.run({task:'priority',text:input},signal)).text; }
    finally {chat.release()}
  }
  return exclusive(pack,async()=>{
    signal.throwIfAborted();
    beginWork();
    const engine=new Worker('/hive/local/engine.js',{type:'module'});
    try {
      await exchange(engine,{load:pack.id},'ready',signal);
      signal.throwIfAborted();
      return (await exchange(engine,{task,text,query},'result',signal)).text;
    } catch (error) {
      if (error.message==='integrity') await removed(pack);
      throw error;
    } finally { engine.terminate(); }
  });
}
