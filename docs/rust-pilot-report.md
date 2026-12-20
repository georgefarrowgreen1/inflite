# InFlite in Rust: pilot results

20 December 2026. Plan: `docs/superpowers/plans/2026-12-20-rust-pilot.md`. Code: branch `claude/optimistic-maxwell-5p7s6k`
in both repositories. Nothing was deployed.

## The answer

**Don't port InFlite's servers to Rust wholesale. Use Rust for the one place it clearly wins: reading untrusted mail.**

| Piece | Kind of code | Speed, Rust vs JS | Reliability | Verdict |
|---|---|---|---|---|
| Today's Worker | Checks requests, waits on the network | 0–27% more CPU per request; up to 23% fewer requests/s | Same answers (112/112 tests, 733 + ~10,000 compared requests) | Keep JS |
| Mail's reader | Parses untrusted input | 4× faster typical, 13× on the slowest 1% | Rust read every message; JS throws on some and can be stalled | Adopt, staged |
| Route network | Pure number-crunching | 2.2–2.8× faster on 3 of 6 functions, 1.4–1.7× slower on 2 | Bit-identical on 60,000 inputs | Optional, not now |

The account and apps Worker (~36k lines) is the same kind of code as Today, where Rust was slower, 22× bigger and 3× more
code. Porting it would cost months for no speed gain.

## 1. Today's Worker (`today-rs/`)

Everything in `today/src` except Hive (~1,760 lines of JS) was rebuilt with `workers-rs`, as 5,400 lines of Rust. Hive's
paths answer as they do with `HIVE_ENABLED=0`.

**Reliability.** All 14 existing test files pass unchanged against the Rust Worker: 112 of 112, the same as JS. 71 of
those tests reach the Rust code; the other 41 test Mail, the front end or JS helpers directly. With a broken build in
place, they fail, so the swap is real. A comparison harness sent 733 fixed requests, about 8,000 random requests and 4,000 altered account
answers to both Workers, and compared every status, header and body: no differences. Fuzzing found one Rust bug during the port (a
panic on a CSP written without a space); it was fixed and tested.

**Speed** (local workerd through `wrangler dev`, 32 connections, 10 s per scenario, median of 5 alternating rounds):

| Request | Requests/s JS → Rust | p99 ms JS → Rust | CPU ms per request JS → Rust |
|---|---|---|---|
| Sign-in check (`/api/session`) | 516 → 445 | 117 → 144 | 2.80 → 3.21 (+15%) |
| Cards (`/api/today`, 9 KB JSON) | 465 → 380 | 144 → 190 | 3.11 → 3.61 (+16%) |
| Settings write (`PUT /api/prefs`) | 426 → 420 | 178 → 182 | 3.29 → 3.32 (+1%) |
| App page through the hub (33 KB HTML rewritten) | 337 → 259 | 195 → 232 | 4.27 → 5.44 (+27%) |
| Mail's frame page | 915 → 759 | 115 → 125 | 1.81 → 2.21 (+23%) |
| `/version` | 928 → 858 | 119 → 125 | 1.75 → 1.93 (+10%) |
| Refused request from another site | 794 → 799 | 132 → 150 | 2.01 → 1.96 (−2%) |

No request failed in either. The CPU figures include workerd's own work per request (about 1.7 ms here, the same for
both), so the Worker code's own share of the difference is larger than the percentages show. The cause is the crossing:
every header, body and binding call goes from Wasm to JS and back.

**Size.** Rust: 437 KB gzipped (840 KB of Wasm). The same JS without Hive: 20 KB gzipped (170 KB with Hive). Start-up in
Node: loading the module, Rust 9 ms vs JS 35 ms (with Hive); first request, Rust 24 ms vs JS 20 ms.

**Known differences.** An out-of-memory trap leaves that one request unanswered (the next gets a fresh instance), where
a panic is answered with the generic 500. A 900,000-deep JSON answer from the account gets 200 after 6.4 s in Rust and
a 500 after 0.7 s in JS; within 1,000 levels both answer the same and Rust is faster. HTML rewriting uses `lol_html`,
which treats a page as UTF-8 where workerd honours a declared charset.

## 2. Mail's reader (`email/rs/mail-read/`)

`email/src/read.js` now holds everything `store()` works out from a message (taken out of `receive.js`). The Rust reader
(the `mail-parser` crate in Wasm) has the same signature in `read-rs.js`, and is used only where `MAIL_READER=rust`.

**Speed** (390 messages, 30 timed reads each, median of 5 runs, Node 22, crossing included):

| | JS (postal-mime) | Rust | Ratio |
|---|---|---|---|
| Median message | 64.5 µs | 14.7 µs | 4.1× |
| p99 | 6,868 µs | 607 µs | 13× |
| Whole set | 96.6 ms | 18.9 ms | 5.1× |

The set leans towards edge cases (it includes both parsers' own test messages), so ordinary mail will sit nearer the
median.

**Reliability.** All 94 Mail tests pass (91 existing, 3 new). 304 of 390 messages read identically and 40 differ only in
line endings. The other 46 fall into 25 recorded causes: Rust is right in 13, JS in 5, and 7 are malformed input either
way. Each is written down in `corpus/disagreements.json`, and the test fails on any new one. Before switching on, the
5 causes where JS is right (mainly boundary matching inside a line and comments in display names) should be fixed or
accepted.

**Safety, and a problem in today's Mail.** Rust read 2.8 million fuzzed messages with no panic or hang. The same fuzzing
found that postal-mime, which production uses now:

- spends 3.5 s of CPU on a crafted 37 KB message (Rust: 1.4 ms), and 9 s on an 80 KB one. A read that runs out of
  time is tried again by the scheduled run, up to twice. This is a cheap way to tie up Mail's Worker, whatever is
  decided about Rust.
- throws on some malformed dates and addresses (47 of ~30,000 inputs), sending the message to the couldn't-read path.
  Rust reads them. Saved examples are in `email/rs/mail-read/fuzz/crashes/`.

**Cost.** +520 KB gzipped on Mail's Worker (about 674 KB gzipped now). `mail-parser` declares Rust 1.98; we built with
1.97 and `--ignore-rust-version`.

**One change on the default path.** Mail on Your Day (bookings, parcels, bills) now sees the 30 attachments that are
kept, with their names cleaned as kept, rather than every attachment.

## 3. Route network (`georgefarrowgreen/rust/routenet/`)

`functions/_fitroutenetwork.js` and what it reaches were ported (~580 lines of JS, 2,150 of Rust). The Rust version is
`functions/_fitroutenetwork.rs.js`, with the same six exports. Nothing uses it yet.

**Reliability.** 10,000 seeded inputs per function: all 60,000 identical to the bit, including the ones that return
nothing or throw. The existing route tests pass with Rust swapped in (23/23), and 200 cases per function match inside
workerd. Getting there took exact copies of JS behaviour (`toFixed`, `Math.hypot`, V8's sort, `-0`), and sine, cosine
and arctangent taken from the host, because their last bits differ between Node and workerd.

**Speed** (realistic inputs, 30 cases × 30 rounds, median of 5 runs, crossing included):

| Function | JS median | Rust median | Rust / JS |
|---|---|---|---|
| `indexedWaypoints` | 225 µs | 94 µs | 0.45 |
| `networkWaypoints` | 1,784 µs | 784 µs | 0.43 |
| `junctionWaypoints` | 2,374 µs (p99 2.8 s) | 899 µs (p99 0.9 s) | 0.36 |
| `terrainWaypoints` | 1.0 µs | 0.9 µs | 0.93 |
| `excursionWaypoints` | 115 µs | 193 µs | 1.68 |
| `connectorWaypoints` | 1,303 µs | 1,817 µs | 1.40 |

The two slower ones call the host's trigonometry thousands of times. Route planning's time is mostly the BRouter round
trips, so the overall gain would be small, except on the rare heavy junction call.

**Size.** 109 KB gzipped (158 KB of it the settlement grid).

## 4. Safety across all three

- No `unsafe` in our Rust. Dependencies do use it internally (Today: 111 crates; Mail: 29; routes: 21).
- `cargo audit`: no known vulnerabilities. One warning: `chrono` (through `workers-rs`) is unmaintained.
- `npm audit` for Today and Mail: no known vulnerabilities.
- The real safety gains came from fuzzing, not from Rust itself: it found postal-mime's CPU and throw problems, and one
  panic in the Rust port before it shipped. Rust turns a class of mistakes into compile errors, but JS on Workers is
  already memory-safe; the difference is in how errors are handled, not in memory.

## 5. What to do next

1. **Protect Mail now**, whichever reader runs: report the postal-mime cases upstream, and bound the work per message.
2. **Switch Mail to the Rust reader in stages**: settle the 5 causes where JS is right, run both readers side by side on
   real mail for a while (store JS's result, log differences), then turn `MAIL_READER=rust` on.
3. **Leave Today and the account and apps Worker in JS.** For the type-safety benefit, add `// @ts-check` with JSDoc types
   to the request-checking code, starting with auth and the account API.
4. **Revisit the route network only if junction planning becomes slow for riders.**

## 6. Done since (Mail 2.32.2)

1. **Mail is protected.** postal-mime was 2.7.6; 4.2.1 already fixes all four saved failures (the 3.0 s message reads in
   108 ms, and both throws now read), so Mail is on 4.2.1, pinned. `read.js` keeps the stored header fields as before;
   every other change in what's read, over the 390-message corpus, is listed by release with the reason it was kept in
   `email/rs/mail-read/corpus/postal-mime-4.json`. A fresh 40,000-input fuzz of 4.2.1 found no bug throws and nothing
   stuck, only limit errors. So there is no case to report upstream except one, a header line counted twice against the
   size limit (`fuzz/crashes/pm4-throw-seed1-28355.eml`, noted in the crate README).
2. **Both readers run on real mail.** `MAIL_READER` is `js`, `rust`, or `shadow`, the default (`email/src/reader.js`).
   - The Rust reader goes first and says how the message is built.
   - Within the bounds (768 KB, 100,000 lines, 1,000 parts, counted again per inline forward), read.js's result is the
     one stored, and the two are compared.
   - Past them, or where read.js throws, Rust's result is stored. Every input known to take postal-mime over ~40 ms is
     past them, and every corpus message is within them.
   - Where Rust fails, read.js is used as before.
   - One log line per message: the path, the names of fields that differ, and counts. Never any message data.
   The Rust reader now reads 361 of 390 corpus messages identically (was 200), with no cause left where JS is right; the
   mail-parser fixes are vendored (`vendor/mail-parser`, diff in the crate README) so they can go upstream. After a
   message over 4 MB the Wasm instance is renewed, so the isolate doesn't keep the memory (some twice the message).
   **Mail 2.32.3: the Rust reader reads all mail** (`MAIL_READER: "rust"` in `email/wrangler.jsonc`), with read.js
   where it fails (can't load, throws or traps), so a message it can't read is read as before. One log line per
   message, `{mailReader:"rust", path:"rust"|"js-fallback", shape, rustFailed?}`; a `js-fallback` line is worth a look.
   Set it back to `"shadow"` or `"js"` to undo.
3. **Auth and the account API are type-checked**: `functions/_auth.js`, `_account.js`, `_accountapi.js`, `_accounts.js`
   and `_identity.js` in georgefarrowgreen start with `// @ts-check`, strict, run by the unit test `server-types.test.mjs`.
   Comments only: each file builds to the same code as before. It found no bugs.
4. Route network: nothing to do.

## Method and caveats

- Machine: 4-core Xeon 2.3 GHz, Node 22.23.5, wrangler 4.171.0, Rust 1.97. Numbers come from local runs, not
  Cloudflare's edge; the ratios carry over better than the absolute figures.
- Today: both Workers ran with the same assets and variables and no other bindings, in front of a stub that returns the
  same bytes every time (`bench/today/`). CPU is workerd's user + system time from `/proc`. Raw results are in
  `bench/results/today.json`.
- Mail and routes: timed in Node (V8, the engine workerd uses), with the JS↔Wasm crossing included. Raw results are in
  `bench/results/mail-*.json` and `routes-*.json`.
- One unrelated unit test in georgefarrowgreen fails before and after these changes (`roofworkspace.test.mjs`: the
  offline integrity hash of Today's `app.js` doesn't match).
- `rust/` in georgefarrowgreen is now private, as `workers/` is (`.assetsignore` and the middleware's `PRIVATE`), so the
  Rust source is never served as a site file.

## Rerun

```sh
# inflite
node bench/today/run.mjs --rounds 5 --json bench/results/today.json
(cd today-rs && worker-build --release && worker-build --release --out-dir build-test . --features test-hooks)
node --import ./today-rs/node/swap.mjs --test tests/upstream.test.cjs    # any of the 14 files
node today-rs/node/compare.mjs
node --test tests/mail-read-diff.test.cjs
(cd email/rs/mail-read && TZ=UTC node bench.mjs --json)

# georgefarrowgreen
ROUTENET_CASES=1000 node --test .tools/tests/unit/fitroutenetwork-rs.test.mjs
node rust/routenet/bench.mjs --json
```
