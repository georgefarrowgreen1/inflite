# Rust pilot: three pieces of InFlite rebuilt in Rust, measured against today's JavaScript

## Intent

Decide, with numbers, whether moving InFlite's server code to Rust is worth it. Rebuild one example of each kind of
server code InFlite has, run the Rust and JavaScript versions side by side, and compare speed, reliability and safety.
The answer decides whether the account and apps Worker (georgefarrowgreen `functions/`, ~36k lines) is ported next.

## Goals

1. **Today's Worker** (`today/src`, I/O-bound: checks a request, passes it to the account, passes the answer back),
   rebuilt as a Rust Worker with `workers-rs`.
2. **Mail's reading of incoming mail** (`email/src/receive.js`: parsing untrusted MIME and everything worked out from
   it), rebuilt in Rust and compiled to WebAssembly.
3. **Fitness's route network** (georgefarrowgreen `functions/_fitroutenetwork.js` and the geometry it uses: pure
   computation), rebuilt in Rust and compiled to WebAssembly.
4. A report with the measurements and a recommendation.

## Non-goals

- Deploying anything, or changing what production runs. All code lives on the session branch.
- The browser code, the BRouter container, Mail's HTTP API, the account and apps Worker.

## Anti-goals

- Numbers that flatter either side: both versions are measured by the same harness, on the same inputs, in the same
  runtime (workerd locally for the Worker, Node/V8 for the libraries), with the method written in the report.
- A Rust version that "passes" by doing less: the existing tests are the referee, and differential tests require
  identical outputs for identical inputs.

## Scope calls (mine, made after reading the code)

- **Hive is left out of Today's port.** `today/src` is 10.5k lines, of which ~8.5k are Hive (the agent system), which
  is the same I/O-bound kind of code as the rest. The rest (~2k lines: API pass-through, hub, Mail host, files,
  identity, system/security/organise capabilities, not-found, contact, London weather, `/version`) is ported in full;
  in the Rust Worker, Hive's paths answer as they do with `HIVE_ENABLED=0`.
- **Mail: reading in Rust, storing in JavaScript.** Parsing the message and deriving every value `store()` keeps
  (addresses, subject, IDs, date, attachments, snippet, unsubscribe, the People/Updates signals) moves to Rust. The
  R2/D1 writes, de-duplication and notices stay in `receive.js`, which calls the Rust reader. The parser changes from
  `postal-mime` to the `mail-parser` crate, so differences between the two are measured, not assumed away.

## Approaches considered

- **A. All Rust Workers via `workers-rs`** for all three. Rejected for Mail and route network: both are called from
  JS Workers that keep their I/O, and a whole-Worker port of their callers is far larger than the pilot.
- **B. Rust libraries called from the existing JS** for all three. Rejected for Today: it would not answer what a Rust
  Worker costs (bundle size, start-up, crossing into JS for every binding).
- **C (chosen). Today as a Rust Worker; Mail and route network as Rust/WebAssembly libraries called from JS.** Covers
  the two ways Rust would actually be adopted, and is what the first answer in this conversation recommended.

## Measurements

- **Speed:** requests/s and p50/p99 latency through workerd with a stub account (Today); per-call time on fixed
  corpora (Mail, route network); CPU time; bundle size; cold start.
- **Reliability:** the existing tests that exercise each piece, run against both; differential tests (same inputs,
  outputs compared).
- **Safety:** random and malformed inputs to both versions, counting crashes, hangs and wrong answers; `cargo audit`;
  `unsafe` count.

## Left to the builder

Crate layout, corpus sources, fuzzing tool, report format.
