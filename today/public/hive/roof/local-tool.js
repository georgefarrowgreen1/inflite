import { model, cacheName, cacheKey, maxInput, reviewLocalAnswer } from "./local-model.js";

const errors = {
  storage: "There isn’t enough browser storage. Free up space and try again.",
  download: "The model could not be saved. Check your connection and available storage.",
  missing: "The browser removed the model. Download it again to continue.",
  integrity: "The model failed verification. Download it again to continue.",
  busy: "Another tab is using the model. Try again in a moment.",
  long: "Try a shorter passage. This one is too long for the model.",
  incomplete: "Hive couldn’t finish this passage. Try a shorter selection.",
  changed: "The suggestion may have changed a detail. It was discarded. Try a shorter selection.",
  engine: "The local model couldn’t run. Check your connection, close other tabs and try again.",
  remove: "The model could not be removed. Check your browser storage settings.",
  timeout: "Hive Local stopped waiting. Try a shorter passage or free up device memory.",
};

function exclusive(action) {
  return navigator.locks.request(cacheName, { ifAvailable: true }, lock => {
    if (!lock) throw Error("busy");
    return action();
  });
}

export function mountLocalTool(root, { signal, draft, confirmRemove }) {
  const el = id => root.querySelector("#local-" + id);
  const modes = [...root.querySelectorAll("[data-local]")];
  const text = el("text"), output = el("output"), consent = el("consent");
  const listen = (target, event, action) => target.addEventListener(event, action, { signal });
  const size = Math.ceil(model.bytes / 1e6) + " MB";
  let selected = modes[0], installed = false, phase = "checking";
  let engine, operation, idle;

  function release() {
    clearTimeout(idle);
    engine?.terminate();
    engine = null;
  }

  function status(message, failed = false) {
    el("status").textContent = message;
    el("status").classList.toggle("local-error", failed);
  }

  function update() {
    const busy = phase !== "idle";
    el("install").disabled = busy || !consent.checked;
    el("run").disabled = busy || !text.value.trim() || text.value.length > maxInput;
    el("run").textContent = selected.textContent;
    const message = draft();
    el("draft").hidden = busy || !!text.value || !message?.trim() || message.length > maxInput;
    el("count").textContent = text.value.length > maxInput
      ? "Remove " + (text.value.length - maxInput) + " characters"
      : text.value.length + " / " + maxInput;
    el("count").classList.toggle("local-error", text.value.length > maxInput);
    for (const mode of modes) {
      mode.disabled = busy;
      mode.setAttribute("aria-pressed", String(mode === selected));
    }
    text.readOnly = busy;
    el("stop").hidden = !["install", "load", "generate"].includes(phase);
    el("stop").textContent = phase === "install" ? "Cancel download" : "Stop";
    el("progress").hidden = phase !== "install";
    el("run").hidden = phase === "load" || phase === "generate";
    el("remove").hidden = !installed || busy;
    el("setup").hidden = installed || busy;
    el("editor").hidden = !installed;
    el("details").hidden = busy;
  }

  function clearResult() {
    output.value = "";
    el("result").hidden = true;
    status("");
  }

  function select(mode) {
    selected = mode;
    clearResult();
    update();
  }

  function idleState(message = "", failed = false) {
    phase = "idle";
    status(message, failed);
    update();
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
          status(data.percent === 100 ? "Verifying model…" : "Downloading model · " + data.percent + "%");
        } else if (data?.type === expected) finish(null, data);
        else finish(Error(data?.code || "engine"));
      };
      restart();
      try { worker.postMessage(message); } catch (error) { finish(error); }
    });
  }

  async function install(abort) {
    if (!consent.checked) return;
    const storage = await navigator.storage?.estimate?.().catch(() => null);
    abort.throwIfAborted();
    if (storage?.quota && storage.quota - storage.usage < model.bytes + 20000000) throw Error("storage");
    await exclusive(async () => {
      abort.throwIfAborted();
      if (await caches.match(cacheKey, { cacheName })) return;
      await caches.delete(cacheName);
      abort.throwIfAborted();
      const downloader = new Worker("/hive/local/download.js", { type: "module" });
      try {
        await exchange(downloader, "install", "installed", abort);
        if (!await caches.match(cacheKey, { cacheName })) throw Error("download");
      } catch (error) {
        downloader.terminate();
        await caches.delete(cacheName);
        throw error;
      } finally { downloader.terminate(); }
    });
    installed = true;
  }

  async function generate(abort) {
    clearTimeout(idle);
    if (!await caches.match(cacheKey, { cacheName })) throw Error("missing");
    abort.throwIfAborted();
    if (!engine) {
      engine = new Worker("/hive/local/engine.js", { type: "module" });
      await exchange(engine, "load", "ready", abort);
    }
    abort.throwIfAborted();
    phase = "generate";
    status("Working on this device…");
    const input = { text: text.value, task: selected.dataset.local };
    const result = await exchange(engine, input, "result", abort);
    abort.throwIfAborted();
    el("review").textContent = reviewLocalAnswer(input.task, input.text, result.text);
    output.value = result.text;
    el("result").hidden = false;
    idle = setTimeout(release, 90000);
  }

  async function act(kind, message, work) {
    if (phase !== "idle" || signal.aborted) return;
    clearResult();
    operation = new AbortController();
    phase = kind;
    status(message);
    update();
    let notice = "", failed = false;
    try {
      notice = await work(operation.signal) || "";
    } catch (error) {
      release();
      failed = !operation.signal.aborted;
      if (["missing", "integrity"].includes(error.message)) {
        installed = false;
        await exclusive(() => caches.delete(cacheName)).catch(() => {});
      }
      notice = failed ? errors[error.message] || errors[kind] || errors.engine : "Stopped.";
    } finally {
      operation = null;
      if (!signal.aborted) {
        idleState(notice, failed);
        if (!el("result").hidden) el("result").scrollIntoView({ block: "nearest" });
      }
    }
  }

  signal.addEventListener("abort", () => {
    operation?.abort();
    release();
    text.value = output.value = "";
    consent.checked = false;
    el("details").open = false;
    for (const id of ["setup", "editor", "progress", "stop", "details", "result"]) el(id).hidden = true;
    status("Checking this browser…");
  }, { once: true });

  el("name").textContent = model.label;
  el("size").textContent = size;
  el("storage").textContent = model.label + " · Q4_K_M · " + size + ". This browser shares the model across tabs and may clear it to free up space.";
  for (const mode of modes) listen(mode, "click", () => select(mode));
  listen(text, "input", () => select(selected));
  listen(output, "input", () => { el("copy").disabled = !output.value.trim(); });
  listen(consent, "change", update);
  listen(el("draft"), "click", () => { text.value = draft(); select(selected); text.focus(); });
  listen(el("stop"), "click", () => operation?.abort());
  listen(el("install"), "click", () => {
    el("meter").removeAttribute("value");
    void act("install", "Preparing download…", install);
  });
  listen(el("run"), "click", () => {
    el("copy").disabled = false;
    void act("load", "Loading on this device…", generate);
  });
  listen(el("remove"), "click", async () => {
    if (!await confirmRemove() || signal.aborted) return;
    void act("remove", "Removing model…", async () => {
      release();
      await exclusive(() => caches.delete(cacheName));
      installed = consent.checked = false;
      text.value = "";
      el("details").open = false;
      return "Model removed from this browser.";
    });
  });
  listen(el("copy"), "click", async () => {
    try { await navigator.clipboard.writeText(output.value); if (!signal.aborted) status("Copied."); }
    catch { if (!signal.aborted) { output.select(); status("Select Copy to copy the text."); } }
  });

  if (!window.isSecureContext || !window.Worker || !window.WebAssembly || !window.caches || !navigator.locks) {
    status("Hive Local needs a browser with WebAssembly and local storage.", true);
    return;
  }
  exclusive(async () => {
    const saved = await caches.match(cacheKey, { cacheName });
    // A tab can exit while downloading, before the error handler can run.
    if (!saved) await caches.delete(cacheName);
    return saved;
  }).then(entry => {
    if (signal.aborted) return;
    installed = !!entry;
    idleState();
  }).catch(error => {
    if (!signal.aborted) status(error.message === "busy" ? errors.busy : "Allow site storage to use Hive Local.", true);
  });
}
