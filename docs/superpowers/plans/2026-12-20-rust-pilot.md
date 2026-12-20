# Rust pilot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild Today's Worker, Mail's message reading and Fitness's route network in Rust, and measure each against the JavaScript it replaces.

**Architecture:** Today becomes a `workers-rs` Worker (`today-rs/`) that the existing Node tests drive through a small adapter. Mail's reading and the route network become Rust crates compiled to WebAssembly with `wasm-bindgen --target web`, behind JS wrappers with the same exports as the JS they mirror. One harness per piece measures both versions identically; the report collects the results.

**Tech Stack:** Rust 1.97, `wasm32-unknown-unknown`, `worker` 0.9.0 + `worker-build` 0.9.0, `wasm-bindgen` 0.2.130, `mail-parser` 1.x, `lol_html`, `serde`/`serde-wasm-bindgen`; Node 22 `node:test`; wrangler 4 / workerd for the Worker benchmark.

**Spec:** `docs/superpowers/specs/2026-12-20-rust-pilot-design.md`

## Global Constraints

- Nothing is deployed and nothing is pushed to `main`; work stays on `claude/optimistic-maxwell-5p7s6k` in both repos.
- No existing test is edited to make Rust pass. A test that only reaches JS internals is reported as not applicable, with the reason.
- Production JS behaviour is unchanged unless a pilot switch (`MAIL_READER=rust`) is set.
- The same harness, inputs and runtime measure both versions; every number in the report names its method.
- The baseline is green: Today's 14 HTTP/API test files pass 112/112; Mail's 4 files 59/59; route 2 files 23/23.

## Review Focus

1. **Oversized or slow bodies** (Today): a body over the cap or an upstream that never answers must give the same status as JS (413 / 502 / 499), without buffering the whole body. Tests: upstream.test.cjs, body.test.cjs under the Rust adapter.
2. **Header-encoded and malformed mail** (Mail): RFC 2047 words, bad charsets, missing From, 64 KB+ headers, truncated MIME. Rust must never panic; mismatches against postal-mime are counted, not hidden. Test: differential corpus + fuzz run.
3. **Floating-point drift** (route network): `toFixed(6)`, `Math.round` (half towards +∞) and `atan2` must give identical outputs. Test: 10,000 random differential cases with exact equality.
4. **Non-ASCII paths and query strings** (Today): `decodeURIComponent` failures and `%2F` tricks in the hub's `plainPath`. Test: canonical-navigation and upstream tests under the adapter, plus differential cases in task 1.
5. **Wasm traps** in a long-lived isolate: a Rust panic must become a 500, not a dead isolate. Test: a forced panic route only in debug builds, plus the panic counter in the fuzz runs.

---

### Task 1: Today as a Rust Worker (`inflite/today-rs/`)

**Files:**
- Create: `today-rs/Cargo.toml`, `today-rs/src/*.rs` (one module per JS module: `api.rs`, `account.rs`, `upstream.rs`, `body.rs`, `hub.rs`, `roof.rs`, `mailhost.rs`, `mailroof.rs`, `files.rs`, `identity.rs`, `extra_apps.rs`, `system.rs` (with security and organise), `workspaces.rs`, `contact.rs`, `london_weather.rs`, `not_found.rs`, `version.rs`, `lib.rs`)
- Create: `today-rs/node/adapter.mjs` (loads the worker-build output in Node, wraps plain-object bindings as `Fetcher`s), `today-rs/node/swap.mjs` (a `module.register` hook that resolves `today/src/index.js` to the adapter), `today-rs/wrangler.toml` (local only, same assets and vars as the root one)
- Create: `today-rs/README.md` (build, test, what isn't ported and why)

**Interfaces:**
- Produces: `today-rs/build/` (worker-build output), and `node --import ./today-rs/node/swap.mjs --test <files>` runs any test with the Rust Worker standing in for `today/src/index.js`.

- [ ] Step 1: Build the adapter and swap hook first, and run the 8 index.js-driven test files under it with a stub Rust Worker; expect failures.
- [ ] Step 2: Port module by module, re-running those tests, until they pass as they do on JS. Hive paths answer as with `HIVE_ENABLED=0`. HTML rewriting uses `lol_html`; bodies stream through (no buffering past the JS caps).
- [ ] Step 3: For the 6 module-level test files (files-api, identity-api, organise-api, security-api, system-api, workspaces-api), route their requests through the Rust Worker where the test calls a handler with `(request, env)`; list the rest as not applicable.
- [ ] Step 4: Report the per-file pass counts, JS versus Rust.

### Task 2: Mail's reading in Rust (`inflite/email/rs/mail-read/`)

**Files:**
- Create: `email/src/read.js`: `readMessage(raw: Uint8Array, { envelopeFrom: string, id: string, domain: string }) -> Promise<Read>`, extracted from `receive.js` `store()` (everything before the first storage call, plus `snippet`, `unsubOf`, the list-unsubscribe-post flag and the header half of `classify` as `bulk: boolean`)
- Modify: `email/src/receive.js`: `store()` calls `readMessage` (JS by default, Rust when `env.MAIL_READER === "rust"`); behaviour otherwise unchanged
- Create: `email/rs/mail-read/` (crate: `read_message(raw: &[u8], envelope_from: &str, id: &str, domain: &str) -> Read`, exported via wasm-bindgen), `email/src/read-rs.js` (same signature as `readMessage`; init from a passed `WebAssembly.Module` or bytes)
- Test: `tests/mail-read-diff.test.cjs` (differential corpus), `email/rs/mail-read/fuzz/` (`cargo fuzz` or a proptest loop)

**Interfaces:**
- `Read = { subject, references, from: {name, email}, to: [{name,email}], cc, replyTo, messageId, inReplyTo, date, text, html, attachments: [{id, filename, type, size, contentId, disposition, content}], snippet, unsub, unsubPost: 0|1, bulk: boolean }`

- [ ] Step 1: Extract `read.js`; the 59 baseline Mail tests still pass.
- [ ] Step 2: Write the differential test over a corpus (the repo's mail fixtures, mail-parser's and postal-mime's public test messages, and generated edge cases) comparing JS and Rust `Read` field by field; expect it to fail before the crate exists.
- [ ] Step 3: Build the crate until the differential test passes, or until each remaining difference is a parser disagreement, documented per field with an example.
- [ ] Step 4: Fuzz both readers on malformed input for a fixed budget; count panics, throws and hangs.

### Task 3: Route network in Rust (`georgefarrowgreen/rust/routenet/`)

**Files:**
- Create: `rust/routenet/` (crate porting `functions/_fitroutenetwork.js` and what it imports: `routeQuality`, `terrainAccess`, `DISTANCE_TOLERANCE`, `MIN_TERRAIN_SHARE` from `_fitroutechoices.js`; `metresBetween`, `pointOK` from `fitness/routes-geometry.js`; `inUK`; `builtUpMetres`, `builtUpEdgeMetres` with `settlement-grid.json` built in)
- Create: `functions/_fitroutenetwork.rs.js`: the same six exports as `_fitroutenetwork.js`, backed by the Wasm
- Test: `.tools/tests/unit/fitroutenetwork-rs.test.mjs` (differential: 10,000 seeded random inputs per export plus inputs captured from the existing unit tests, exact equality)

- [ ] Step 1: Write the differential test against a stub; expect failures.
- [ ] Step 2: Port until every case is identical.
- [ ] Step 3: Run the existing route unit tests against the Rust exports where they call these functions.

### Task 4: Measurements and report

**Files:**
- Create: `bench/` in each repo (Today: wrangler dev for both Workers, a stub account, a fixed request mix, an open-loop load generator; reports req/s, p50/p99, workerd CPU seconds per 1,000 requests, cold start, gzipped bundle. Mail and route network: per-call time on the corpus and random inputs, including the JS↔Wasm crossing, with warm-up; Wasm and JS bundle sizes)
- Create: `docs/rust-pilot-report.md`, and the same as a published page

- [ ] Step 1: Run each harness 5 times; report medians and spread.
- [ ] Step 2: Safety: `cargo audit`, `unsafe` count (ours and dependencies'), fuzz results.
- [ ] Step 3: Write the report: numbers, method, what wasn't ported, recommendation.
