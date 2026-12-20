// Loads the Rust Worker (worker-build's output) in Node, as workerd would run it, for the JS Worker's own tests.
//   load() → { fetch(request, env, ctx), scheduled(controller, env, ctx), forgetProbe(), module(name, request, env, ctx) }
// Bindings: workerd gives a Worker its service bindings as Fetcher objects; the tests give plain objects with a fetch
// method. Each such value is passed on wrapped in a Fetcher (one per object, so its identity stays the same from one
// request to the next) that calls the object's own fetch, whatever it is at the time (tests replace it).
// Uncaught errors: workerd dispatches them to the Worker's "error" listeners (the shim's, which marks a trapped
// instance for a fresh start). The microtasks Rust's futures run on are wrapped here to do the same, so a panic's trap
// ends as it would in workerd, not as an uncaught exception in the test process.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// (the build with the test hooks: forgetProbe and each module's handler; TODAY_RS_BUILD picks another)
const BUILD = resolve(here, "..", process.env.TODAY_RS_BUILD || "build-test");

export class Fetcher {
  #target;
  constructor(target) { this.#target = target; }
  fetch(...args) { return this.#target.fetch(...args); }
  connect(...args) { return this.#target.connect(...args); }
}
const fetchers = new WeakMap();
const bound = (v) => {
  if (v === null || (typeof v !== "object" && typeof v !== "function") || v instanceof Fetcher || typeof v.fetch !== "function") return v;
  let f = fetchers.get(v);
  if (!f) fetchers.set(v, (f = new Fetcher(v)));
  return f;
};
function bindings(env) {
  if (env === null || typeof env !== "object") return env;
  const out = {};
  for (const k of Object.keys(env)) out[k] = bound(env[k]);
  return out;
}

let loaded;
async function instantiate() {
  let src = readFileSync(join(BUILD, "index.js"), "utf8");
  src = src.replace(/import\s*\{([^}]*)\}\s*from\s*"cloudflare:workers";?/g, (_, names) =>
    names.split(",").map((n) => n.trim()).filter(Boolean).map((n) => {
      const [a, b = a] = n.split(/\s+as\s+/);
      return `const ${b} = globalThis.__todayRs.workers.${a};`;
    }).join(""));
  src = src.replace(/import source (\w+) from\s*"\.\/index_bg\.wasm";?/, (_, v) => `const ${v} = new WebAssembly.Module(globalThis.__todayRs.wasm);`);
  src = src.replace(/\baddEventListener\("error"/, 'globalThis.__todayRs.onError("error"');
  src = src.replace(/\bqueueMicrotask\((\w+)\)/g, "queueMicrotask(globalThis.__todayRs.guard($1))");
  const listeners = [];
  globalThis.__todayRs = {
    workers: {
      WorkerEntrypoint: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } },
      tracing: { getActiveSpan: () => null, withActiveSpan: (_n, f) => f() },
    },
    wasm: readFileSync(join(BUILD, "index_bg.wasm")),
    onError: (_type, f) => listeners.push(f),
    guard: (f) => () => {
      try { f(); }
      catch (error) {
        if (!(error instanceof WebAssembly.RuntimeError) || !listeners.length) throw error;
        for (const l of listeners) l({ error });
      }
    },
  };
  const out = join(BUILD, "node");
  mkdirSync(out, { recursive: true });
  const file = join(out, "index.mjs");
  writeFileSync(file, src);
  const Entry = (await import(pathToFileURL(file).href)).default;
  const calls = new Map();
  if (process.env.TODAY_RS_TRACE) process.on("exit", () => console.error("today-rs calls:", JSON.stringify(Object.fromEntries(calls))));
  const entry = (env, ctx, name) => {
    calls.set(name, (calls.get(name) || 0) + 1);
    return new Entry(ctx, bindings(env));
  };
  return {
    fetch: (request, env, ctx) => entry(env, ctx, "fetch").fetch(request),
    scheduled: (controller, env, ctx) => entry(env, ctx, "scheduled").scheduled(controller),
    forgetProbe: () => entry({}, {}, "forgetProbe").forgetProbe(),
    module: (name, request, env, ctx) => entry(env, ctx, name).testModule(name, request, bindings(env), ctx),
  };
}

export function load() {
  return (loaded ??= instantiate());
}
