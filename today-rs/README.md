# today-rs: InFlite Today's Worker in Rust

A pilot port of the Today Worker (`today/src/index.js`, its non-Hive modules and `shared/*.js`) to Rust on
[workers-rs](https://github.com/cloudflare/workers-rs). It answers every request the JS Worker answers, the
same way: statuses, status text, headers, JSON wording (curly apostrophes included), cookies, allow-lists,
timeouts, byte caps, 499 on a cancelled request, no retried writes. Bodies stream where the JS streams. HTML
rewriting uses `lol_html`, the library behind `HTMLRewriter`.

It's local only. Nothing here is deployed, and `wrangler.toml` has no routes or crons.

## Layout

| Path | What |
| --- | --- |
| `src/lib.rs` | entry points (`fetch`, `scheduled`), the router (`index.js`), the panic answer |
| `src/<module>.rs` | one per JS module: `account`, `api` (index.js's `/api/*`), `apps`, `body` (+ `shared/bounded-body.js`), `browser_origin`, `contact`, `extra_apps`, `files`, `hub`, `identity`, `london_weather`, `mailhost`, `mailroof`, `not_found` (+ `shared/not-found.js`), `roof`, `system` (`system`, `security`, `organise`), `upstream` (+ `shared/upstream.js`), `version` (`shared/asset-build.js`), `workspaces` |
| `src/js.rs` | the few JS bindings `web-sys` doesn't have (`Fetcher`-like `fetch`, `getSetCookie`, `waitUntil`, …) |
| `src/json.rs` | JSON with JavaScript's semantics (`JSON.parse`/`JSON.stringify`: key order, `__proto__`, lone surrogates, number formatting via `ryu-js`); parse, stringify, clone and drop are all iterative, so deep input can't overflow the stack |
| `src/text.rs` | JS string helpers: `trim` (JS whitespace), `Number()`, percent-decoding, … |
| `node/adapter.mjs` | loads a worker-build output in Node (see below) |
| `node/swap.mjs`, `node/hooks.mjs`, `node/swap/*.mjs` | run the repository's own tests against the Rust Worker, unchanged |
| `node/compare.mjs` | differential check: 733 requests through both Workers, compared byte for byte, then timed |
| `node/fuzz.mjs` | differential fuzz: ~6,000 random requests and upstream answers, plus ~4,000 mutated upstream JSON manifests |

## Build

Needs rustc stable (1.97 used), the `wasm32-unknown-unknown` target and `worker-build` 0.9.0 (`cargo install worker-build --version 0.9.0`).

```sh
cd today-rs
worker-build --release                                                # production: build/
worker-build --release --out-dir build-test . --features test-hooks   # for the tests: build-test/
cargo test --release                                                  # Rust unit tests (host target)
```

The `test-hooks` feature adds `forgetProbe`, `testModule(name, request, env, ctx)` (one module's handler, so a
test that imports a single JS module reaches its Rust twin), and two routes: `/__today-rs/panic` and
`/__today-rs/oom`. The production build has none of these.

Release profile: `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`. `wasm-opt -Oz` drops the
names section (−335 KB). `strip = true` isn't used because it also drops the `target_features` section
wasm-bindgen reads.

## Test

From the repository root:

```sh
# the repository's tests, JS
node --test tests/files-api.test.cjs
# the same tests, Rust (TODAY_RS_TRACE=1 prints how often each Rust entry point was called)
TODAY_RS_TRACE=1 node --import ./today-rs/node/swap.mjs --test tests/files-api.test.cjs
# JS vs Rust, request by request (ROUNDS=n times both; TODAY_RS_BUILD=build uses the production build)
node today-rs/node/compare.mjs
node today-rs/node/fuzz.mjs          # SEED=n, N=requests
```

The 14 test files that exercise Today's Worker are body, canonical-mail, canonical-navigation, extra-apps,
not-found, shell-loading, upstream, workspace-worker-security, files-api, identity-api, organise-api,
security-api, system-api and workspaces-api. All 112 tests pass under both Workers.

How the swap works: `node/hooks.mjs` is a module resolve hook. It applies only to imports made from `tests/`.
It points 14 Worker module URLs (`today/src/index.js`, `hub.js`, `files.js`, …) at `node/swap/*.mjs`. Each of
those re-exports the original module and replaces its handlers with the Rust ones, so helpers the tests import
directly still come from the JS. A test that never reaches a swapped handler doesn't test the Rust (see the
trace counts). No test file is changed.

`node/adapter.mjs` loads worker-build's `index.js` in Node. It rewrites `cloudflare:workers`, `import source`,
and the shim's `addEventListener("error")`, and it routes Wasm traps from microtasks to the shim's error
listeners the way workerd's error event does. It wraps every env value that has a `fetch` function in a
`Fetcher` class that delegates to the original, as workers-rs expects of service bindings.

## Not ported, and why

- **Hive** (`today/src/hive*.js`) is out of scope. `/hive`, `/hive/*`, `/hive.*`, `/atlas`, `/atlas/*` and
  `/atlas.svg` answer as the JS does with `HIVE_ENABLED = "0"`: a JSON 404, "Not found.". Hive's roof switch is
  always off. The JS turns it on whenever `HIVE_ENABLED` isn't `"0"`.
- **`scheduled`** does nothing. Every cron job it runs is Hive's.

## Where it isn't identical

- **HTML rewriting** can't be compared in Node, which has no `HTMLRewriter`. The Rust rewriter was checked on
  its own, including chunked input split mid-character. `lol_html` is fed the body as UTF-8. workerd's
  `HTMLRewriter` honours a declared non-UTF-8 charset.
- **Very deep JSON** (the `/api/boot` merge of an account answer nested about 900,000 deep): the JS answers 500,
  because `JSON.stringify` throws `RangeError`. The Rust answers 200, but takes about 6 s and much more memory.
  Inside the 4 MB cap, either one can exceed Workers' 128 MB. At realistic depths (1,000) both answer the same,
  with Rust faster (15 ms vs 39 ms).
- **Traps other than panics** (out of memory, stack overflow): a panic answers every open request with the JS
  Worker's generic 500, then the instance reinitialises. A trap that isn't a panic can't answer, because
  wasm-bindgen makes every JS call trap once the instance is terminated, the abort handler's included. The
  trapped request is left to the runtime. The next request gets a fresh instance (tested with
  `/__today-rs/oom`). A JS isolate that runs out of memory is lost too.
- **Upstream values that aren't `Response`s** (a duck-typed object from a mocked binding) are rejected as the
  JS rejects them in most places. A few return a 502 or 500 where the JS would have read the object's fields.
- **Timing**: the Rust handler starts one microtask later (`spawn_local`). The build-version cache is global,
  where the JS keeps one per `assetBuild` closure. Both read the same asset, so the answers match.
- **URL parsing** uses the `url` crate (WHATWG). It matched V8 on every URL in the compare and fuzz runs, but
  IDNA edge cases may differ.

## Safety

- `#![forbid(unsafe_code)]` holds across the crate.
- No `unwrap`/`expect` outside `#[cfg(test)]`. The only `panic!` is the test-hooks panic route.
- A panic answers every open request with `{"error":"Something went wrong. Try again."}` (500, the JS's SAFE
  headers), and the instance is reinitialised before the next request. The isolate never stays dead.
- Slicing on request or upstream data is bounds-checked by construction. The fuzz run found and fixed one
  exception: `frames_none` on a CSP of `;frame-ancestors 'none'` (no space) sliced `[2..1]` and panicked
  (answered 500, where the JS answered 200). It's fixed and covered by a unit test.
